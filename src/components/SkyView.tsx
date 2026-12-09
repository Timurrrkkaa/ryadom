import { useEffect, useMemo, useState } from 'react';
import { Plane } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { distanceKm, formatKm } from '../lib/geo';
import { fetchSky, flightLabel, moodOf, moonPhase, type Sky, type SkyMood } from '../lib/sky';
import { Card } from './ui';

const BG: Record<SkyMood, string> = {
  dawn: 'linear-gradient(180deg,#6d7bd6 0%,#f4a6b8 55%,#ffd9a0 100%)',
  day: 'linear-gradient(180deg,#4aa3f0 0%,#8cc9ff 60%,#d6efff 100%)',
  dusk: 'linear-gradient(180deg,#3a3d8f 0%,#c4608f 55%,#ff9a6a 100%)',
  night: 'linear-gradient(180deg,#070b20 0%,#141a45 60%,#26306b 100%)',
};
const MOOD_NAME: Record<SkyMood, string> = { dawn: 'Рассвет', day: 'День', dusk: 'Закат', night: 'Ночь' };

function useSkyOf(lat?: number, lon?: number) {
  const [s, setS] = useState<Sky | null>(null);
  useEffect(() => {
    if (lat == null || lon == null) return;
    let alive = true;
    const load = () => fetchSky(lat, lon).then((x) => alive && setS(x)).catch(() => {});
    load();
    const id = setInterval(load, 15 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [lat, lon]);
  return s;
}

function Moon({ size = 34 }: { size?: number }) {
  const { p } = moonPhase();
  const r = 16;
  const k = Math.cos(2 * Math.PI * p);
  const rx = Math.abs(k) * r;
  const waxing = p < 0.5;
  const sweepT = waxing ? (k > 0 ? 0 : 1) : k > 0 ? 1 : 0;
  const d = `M 20 ${20 - r} A ${r} ${r} 0 0 ${waxing ? 1 : 0} 20 ${20 + r} A ${rx} ${r} 0 0 ${sweepT} 20 ${20 - r} Z`;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r={r} fill="rgba(255,255,255,.14)" />
      <path d={d} fill="#fdf6d8" />
    </svg>
  );
}

const STARS = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 53 + 11) % 100,
  y: (i * 37 + 7) % 70,
  s: 1 + (i % 3) * 0.6,
  o: 0.4 + (i % 4) * 0.15,
}));

function Panel({ who, city, sky }: { who: string; city: string; sky: Sky | null }) {
  const mood = sky ? moodOf(sky) : 'day';
  const night = mood === 'night';
  const cloudOpacity = sky ? Math.min(0.9, sky.clouds / 100) : 0;
  const hh = sky ? `${String(Math.floor(sky.localMin / 60)).padStart(2, '0')}:${String(sky.localMin % 60).padStart(2, '0')}` : '--:--';
  return (
    <div className="relative flex h-44 flex-col justify-between overflow-hidden rounded-2xl p-3 text-white" style={{ background: BG[mood] }}>
      {night &&
        STARS.map((s, i) => (
          <span key={i} className="absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, opacity: s.o * (1 - cloudOpacity * 0.8) }} />
        ))}
      {sky && (
        <div className="absolute right-3 top-3">
          {night ? <Moon /> : <div className="h-8 w-8 rounded-full bg-amber-100 shadow-[0_0_28px_8px_rgba(255,230,160,.65)]" style={{ opacity: 1 - cloudOpacity * 0.6 }} />}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/4 rounded-t-[50%] bg-white blur-xl" style={{ opacity: cloudOpacity * (night ? 0.18 : 0.55) }} />
      <div className="relative">
        <div className="text-[10px] font-bold uppercase tracking-[0.16em] opacity-70">{who}</div>
        <div className="text-base font-semibold leading-tight">{city}</div>
        <div className="text-xs opacity-80">{hh} · {sky ? MOOD_NAME[mood] : '…'}</div>
      </div>
      <div className="relative text-[11px] leading-snug opacity-90">
        {sky ? (
          <>
            <div>☁️ облачность {sky.clouds}% · {sky.temp}°</div>
            <div>🌅 {sky.sunrise} · 🌇 {sky.sunset}</div>
          </>
        ) : (
          'Загрузка…'
        )}
      </div>
    </div>
  );
}

export default function SkyView() {
  const { profile, partner } = useApp();
  const mySky = useSkyOf(profile?.lat, profile?.lon);
  const theirSky = useSkyOf(partner?.lat, partner?.lon);
  const moon = useMemo(() => moonPhase(), []);
  if (!profile) return null;
  const km = partner ? distanceKm(profile.lat, profile.lon, partner.lat, partner.lon) : 0;

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between">
        <div className="eyebrow">Небо над нами</div>
        <div className="text-xs opacity-60">{moon.name} · {moon.illum}%</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Panel who="Ты" city={profile.city} sky={mySky} />
        <Panel who={partner?.name ?? 'Партнёр'} city={partner?.city ?? '—'} sky={partner ? theirSky : null} />
      </div>
      {partner && (
        <div className="rounded-2xl bg-black/[.04] p-3 dark:bg-white/[.06]">
          <svg viewBox="0 0 320 90" className="w-full" aria-hidden>
            <path d="M 34 62 Q 160 -18 286 62" fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.5" strokeDasharray="3 6" strokeLinecap="round" />
            <circle cx="34" cy="62" r="6" fill="#f43f5e" />
            <circle cx="286" cy="62" r="6" fill="#6366f1" />
            <circle cx="34" cy="62" r="11" fill="none" stroke="#f43f5e" strokeOpacity=".35" />
            <circle cx="286" cy="62" r="11" fill="none" stroke="#6366f1" strokeOpacity=".35" />
          </svg>
          <div className="-mt-2 flex items-center justify-between text-xs opacity-70">
            <span>{profile.city}</span>
            <span>{partner.city}</span>
          </div>
          <div className="mt-2 flex flex-col items-center gap-0.5 text-center">
            <div className="font-display text-2xl font-semibold">{formatKm(km)}</div>
            <div className="flex items-center gap-1.5 text-xs opacity-70">
              <Plane className="h-3.5 w-3.5" /> {flightLabel(km)}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
