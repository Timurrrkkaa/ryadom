export interface Sky {
  clouds: number; // %
  temp: number;
  isDay: boolean;
  sunrise: string; // HH:MM локальное
  sunset: string;
  localMin: number; // минут от полуночи (локально)
  sunriseMin: number;
  sunsetMin: number;
}

const toMin = (iso: string) => {
  const t = iso.split('T')[1] ?? '00:00';
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

export async function fetchSky(lat: number, lon: number): Promise<Sky> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,cloud_cover,is_day&daily=sunrise,sunset&forecast_days=1&timezone=auto`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('sky');
  const j = await r.json();
  const rise = j.daily.sunrise[0] as string;
  const set = j.daily.sunset[0] as string;
  return {
    clouds: Math.round(j.current.cloud_cover),
    temp: Math.round(j.current.temperature_2m),
    isDay: j.current.is_day === 1,
    sunrise: rise.split('T')[1],
    sunset: set.split('T')[1],
    localMin: toMin(j.current.time as string),
    sunriseMin: toMin(rise),
    sunsetMin: toMin(set),
  };
}

export type SkyMood = 'dawn' | 'day' | 'dusk' | 'night';
export function moodOf(s: Sky): SkyMood {
  const near = 45;
  if (Math.abs(s.localMin - s.sunriseMin) <= near) return 'dawn';
  if (Math.abs(s.localMin - s.sunsetMin) <= near) return 'dusk';
  return s.isDay ? 'day' : 'night';
}

const SYNODIC = 29.530588853;
export function moonPhase(d = new Date()) {
  const jd = d.getTime() / 86400000 + 2440587.5;
  const age = (((jd - 2451550.1) % SYNODIC) + SYNODIC) % SYNODIC;
  const p = age / SYNODIC; // 0 новолуние, .5 полнолуние
  const illum = (1 - Math.cos(2 * Math.PI * p)) / 2;
  const names: [number, string][] = [
    [0.03, 'Новолуние'], [0.22, 'Растущий месяц'], [0.28, 'Первая четверть'], [0.47, 'Растущая луна'],
    [0.53, 'Полнолуние'], [0.72, 'Убывающая луна'], [0.78, 'Последняя четверть'], [0.97, 'Убывающий месяц'], [1.01, 'Новолуние'],
  ];
  const name = names.find(([lim]) => p < lim)![1];
  return { p, illum: Math.round(illum * 100), name };
}

export function flightLabel(km: number): string {
  if (km < 30) return 'вы почти рядом';
  const h = km / 800 + 0.5;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60 / 5) * 5;
  return `≈ ${hh} ч ${String(mm === 60 ? 0 : mm).padStart(2, '0')} мин на самолёте`;
}
