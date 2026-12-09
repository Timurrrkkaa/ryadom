import { useEffect, useState } from 'react';
import { fetchWeather, type Weather } from './weather';

export function useNow(intervalMs = 15000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useWeather(lat?: number, lon?: number): Weather | null {
  const [w, setW] = useState<Weather | null>(null);
  useEffect(() => {
    if (lat == null || lon == null) return;
    let alive = true;
    const load = () =>
      fetchWeather(lat, lon)
        .then((x) => alive && setW(x))
        .catch(() => {});
    load();
    const id = setInterval(load, 15 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [lat, lon]);
  return w;
}

/**
 * iPhone: Vibration API в Safari нет, но клик по скрытому <input type="checkbox" switch>
 * (iOS 17.4+) даёт лёгкий тактильный «тик». Работает только внутри касания пальцем.
 */
function iosTick() {
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.appendChild(input);
  document.head.appendChild(label);
  label.click();
  document.head.removeChild(label);
}

/** Настоящая вибрация есть (Android); на iPhone — только «тик» внутри касания. */
export const hasVibrationApi = typeof navigator !== 'undefined' && 'vibrate' in navigator;

export function vibrate(pattern: number | number[]) {
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
      return;
    }
    iosTick();
  } catch {
    /* нет вибрации — остаётся визуальный отклик */
  }
}

/** Проверка вибрации для экрана настроек: что умеет устройство + пробная вибрация (вызывать из нажатия). */
export function hapticDiagnose(): string[] {
  const ua = navigator.userAgent;
  const isIos = /iP(hone|ad|od)/.test(ua);
  const m = /OS (\d+)[_.](\d+)/.exec(ua);
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const out = [
    `Устройство: ${isIos ? `iPhone/iPad${m ? `, iOS ${m[1]}.${m[2]}` : ''}` : /Android/.test(ua) ? 'Android' : 'другое'}`,
    `Vibration API: ${'vibrate' in navigator ? 'есть' : 'нет'}`,
    `Открыто как приложение с экрана «Домой»: ${standalone ? 'да' : 'нет'}`,
  ];
  vibrate([200, 100, 200]);
  out.push('Пробная вибрация отправлена — почувствовал(а)?');
  return out;
}
