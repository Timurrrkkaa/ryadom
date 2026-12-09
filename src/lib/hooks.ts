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
