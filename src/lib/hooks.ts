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

let tickLabel: HTMLLabelElement | null = null;

/**
 * iPhone: Vibration API в Safari не существует, но переключатель <input type="checkbox" switch>
 * (iOS 17.4+) даёт лёгкий тактильный «тик». Срабатывает только внутри касания пальцем.
 */
function iosTick() {
  if (!tickLabel) {
    const l = document.createElement('label');
    l.setAttribute('aria-hidden', 'true');
    l.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    const i = document.createElement('input');
    i.type = 'checkbox';
    i.setAttribute('switch', '');
    l.appendChild(i);
    document.body.appendChild(l);
    tickLabel = l;
  }
  tickLabel.click();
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
