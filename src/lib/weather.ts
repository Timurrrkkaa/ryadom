export interface Weather {
  temp: number;
  kind: 'clear' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
}

function kindFor(code: number): Weather['kind'] {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2 || code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 71 && code <= 77) return 'snow';
  if (code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'rain';
}

export async function fetchWeather(lat: number, lon: number): Promise<Weather> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('weather');
  const j = await r.json();
  return { temp: Math.round(j.current.temperature_2m), kind: kindFor(j.current.weather_code) };
}

export interface CityHit {
  city: string;
  label: string;
  lat: number;
  lon: number;
  timezone: string;
}

export async function searchCity(q: string): Promise<CityHit[]> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=ru&format=json`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('geocoding');
  const j = await r.json();
  return (j.results ?? []).map((x: any) => ({
    city: x.name as string,
    label: [x.name, x.admin1, x.country].filter(Boolean).join(', '),
    lat: x.latitude as number,
    lon: x.longitude as number,
    timezone: (x.timezone as string) || 'UTC',
  }));
}
