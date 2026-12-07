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

export function vibrate(pattern: number | number[]) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    /* iOS Safari не поддерживает Vibration API — остаётся визуальный отклик */
  }
}
