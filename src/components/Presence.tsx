import { useEffect, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { motion } from 'framer-motion';
import { Cloud, CloudFog, CloudLightning, CloudRain, MapPin, Moon, Pencil, Snowflake, Sun } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { useNow, useWeather } from '../lib/hooks';
import { notifyPartner } from '../lib/push';
import { agoLabel, browserTz, diffLabel, formatClock } from '../lib/time';
import type { Weather } from '../lib/weather';
import { Avatar, Button, Card, Input, Sheet } from './ui';

const ICONS: Record<Weather['kind'], typeof Sun> = {
  clear: Sun,
  cloud: Cloud,
  fog: CloudFog,
  rain: CloudRain,
  snow: Snowflake,
  storm: CloudLightning,
};

const QUICK = ['🙂', '😴', '🥰', '😤', '🤒', '🎧', '☕️', '💼', '🌧️', '✨'];

export const MODES: [string, string][] = [
  ['study', '📚 Учусь'],
  ['travel', '🚗 В дороге'],
  ['free', '📞 Свободен для звонка'],
  ['dnd', '🔕 Не беспокоить'],
];
const modeLabel = (m?: string) => MODES.find((x) => x[0] === m)?.[1];
const energyLabel = (n: number) => (n <= 10 ? 'на нуле' : n >= 100 ? 'полон сил' : `${n}%`);

export default function Presence() {
  const { user, profile, partner } = useApp();
  const now = useNow(15000);
  const weather = useWeather(partner?.lat, partner?.lon);
  const [editing, setEditing] = useState(false);
  const [bed, setBed] = useState(false);
  const [emoji, setEmoji] = useState(profile?.statusEmoji ?? '🙂');
  const [text, setText] = useState(profile?.statusText ?? '');
  const [energy, setEnergy] = useState(profile?.energy ?? 70);
  const [mode, setMode] = useState(profile?.mode ?? '');
  const [night, setNight] = useState('');

  // Я проснулся и открыл приложение спустя 4+ часа — «сон» снимается сам
  const sleepAtMs = profile?.sleepAt?.toMillis?.();
  useEffect(() => {
    if (!user || !profile?.sleeping || !sleepAtMs) return;
    if (Date.now() - sleepAtMs > 4 * 3600_000 && document.visibilityState === 'visible') {
      updateDoc(doc(db, 'users', user.uid), { sleeping: false }).catch(() => {});
    }
  }, [user, profile?.sleeping, sleepAtMs]);

  if (!partner || !profile) return null;
  const tz = partner.timezone || 'UTC';
  const myTz = profile.timezone || browserTz();
  const last = partner.lastSeen?.toMillis?.();
  const online = last ? now.getTime() - last < 150_000 : false;
  const WIcon = weather ? ICONS[weather.kind] : Sun;
  const pMode = modeLabel(partner.mode);
  const myName = profile.name || 'Партнёр';

  async function saveStatus() {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), { statusEmoji: emoji, statusText: text.trim(), energy, mode });
    const m = modeLabel(mode);
    void notifyPartner(partner?.uid, `${emoji} ${myName}: ${text.trim() || m || 'новый статус'}`, 'status');
    setEditing(false);
  }

  async function goToBed() {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), {
      sleeping: true,
      sleepNote: night.trim(),
      sleepAt: serverTimestamp(),
    });
    void notifyPartner(partner?.uid, `🌙 ${myName} ложится спать${night.trim() ? ': ' + night.trim().slice(0, 90) : ''}`, 'sleep');
    setNight('');
    setBed(false);
  }

  async function wakeUp() {
    if (user) await updateDoc(doc(db, 'users', user.uid), { sleeping: false });
  }

  return (
    <>
      <Card className="relative overflow-hidden p-5">
        {partner.sleeping && (
          <>
            <div className="pointer-events-none absolute inset-0 bg-indigo-950/25" />
            <motion.div
              className="pointer-events-none absolute right-5 top-4 text-3xl"
              animate={{ y: [0, -6, 0], rotate: [-8, 8, -8] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
            >
              🌙
            </motion.div>
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="pointer-events-none absolute text-xs text-yellow-100"
                style={{ right: 70 + i * 22, top: 14 + (i % 2) * 18 }}
                animate={{ opacity: [0.2, 1, 0.2] }}
                transition={{ duration: 2.4 + i * 0.7, repeat: Infinity }}
              >
                ✦
              </motion.span>
            ))}
          </>
        )}

        <div className="relative flex items-center gap-3">
          <div className="relative">
            <div className="rounded-full p-[3px] bg-gradient-to-br from-orange-300 via-rose-300 to-violet-300">
              <div className="rounded-full bg-white p-[2px] dark:bg-stone-900">
                <Avatar url={partner.avatarUrl} name={partner.name} size={50} />
              </div>
            </div>
            <span
              className={`absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-stone-900 ${partner.sleeping ? 'bg-indigo-400' : online ? 'bg-emerald-400' : 'bg-stone-300'}`}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold">{partner.name}</div>
            <div className="flex items-center gap-1 text-sm opacity-60">
              <MapPin className="h-3.5 w-3.5" /> {partner.city}
              <span className="mx-1">·</span>
              {partner.sleeping ? 'спит' : online ? 'в сети' : last ? agoLabel(now.getTime() - last) : 'не появлялся(ась)'}
            </div>
          </div>
        </div>

        <div className="relative mt-5 flex items-end justify-between">
          <div>
            <div className="font-display text-[56px] font-medium leading-none tabular-nums tracking-tight">{formatClock(tz, now)}</div>
            <div className="mt-2 text-sm opacity-60">{diffLabel(myTz, tz, now)}</div>
          </div>
          <div className="flex items-center gap-2 text-right">
            <WIcon className="h-8 w-8 opacity-70" strokeWidth={1.5} />
            <div className="font-display text-4xl font-medium tabular-nums">{weather ? `${weather.temp}°` : '—'}</div>
          </div>
        </div>

        <div className="relative mt-5 flex items-center gap-3 rounded-2xl bg-white/50 px-4 py-3 ring-1 ring-inset ring-black/[.04] dark:bg-white/10 dark:ring-white/10">
          <span className="text-2xl">{partner.statusEmoji || '🙂'}</span>
          <span className="flex-1 text-sm">{partner.statusText || 'Без статуса'}</span>
        </div>

        {(partner.energy != null || pMode) && (
          <div className="relative mt-3 flex flex-col gap-2">
            {partner.energy != null && (
              <div>
                <div className="mb-1 flex justify-between text-xs opacity-60">
                  <span>⚡ Энергия</span>
                  <span>{energyLabel(partner.energy)}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-black/10 shadow-inner dark:bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-300 via-amber-300 to-emerald-400 transition-all duration-700"
                    style={{ width: `${partner.energy}%` }}
                  />
                </div>
              </div>
            )}
            {pMode && <div className="chip w-fit">{pMode}</div>}
          </div>
        )}

        <div className="relative mt-4 grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              setEmoji(profile.statusEmoji || '🙂');
              setText(profile.statusText || '');
              setEnergy(profile.energy ?? 70);
              setMode(profile.mode ?? '');
              setEditing(true);
            }}
            className="btn-soft"
          >
            <Pencil className="h-3.5 w-3.5" /> Мой статус
          </button>
          {profile.sleeping ? (
            <button onClick={wakeUp} className="btn-soft">
              ☀️ Я проснулся(ась)
            </button>
          ) : (
            <button onClick={() => setBed(true)} className="btn-soft">
              <Moon className="h-3.5 w-3.5" /> Я ложусь спать
            </button>
          )}
        </div>
      </Card>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Мой статус">
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap gap-2">
            {QUICK.map((e) => (
              <button
                key={e}
                onClick={() => setEmoji(e)}
                className={`h-11 w-11 rounded-2xl text-2xl ${emoji === e ? 'bg-stone-900/10 ring-2 ring-stone-400' : 'bg-black/5 dark:bg-white/10'}`}
              >
                {e}
              </button>
            ))}
          </div>
          <Input maxLength={60} placeholder="Коротко о настроении" value={text} onChange={(e) => setText(e.target.value)} />

          <div>
            <div className="mb-2 flex justify-between text-sm">
              <span>⚡ Заряд энергии</span>
              <span className="opacity-60">{energyLabel(energy)}</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={10}
              value={energy}
              onChange={(e) => setEnergy(Number(e.target.value))}
              className="w-full accent-rose-400"
            />
            <div className="flex justify-between text-xs opacity-50">
              <span>на нуле</span>
              <span>полон сил</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {MODES.map(([k, label]) => (
              <button
                key={k}
                onClick={() => setMode(mode === k ? '' : k)}
                className={`chip ${mode === k ? '!bg-stone-900 !text-white dark:!bg-white dark:!text-stone-900' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
          <Button onClick={saveStatus}>Сохранить</Button>
        </div>
      </Sheet>

      <Sheet open={bed} onClose={() => setBed(false)} title="Спокойной ночи 🌙">
        <div className="flex flex-col gap-4">
          <p className="text-sm opacity-70">Оставь пару слов — партнёр увидит их утром первым сообщением.</p>
          <textarea
            value={night}
            onChange={(e) => setNight(e.target.value)}
            rows={4}
            maxLength={300}
            placeholder="О чём подумал(а) перед сном или что снилось…"
            className="w-full resize-none rounded-2xl bg-black/5 p-4 text-base outline-none placeholder:text-stone-400 dark:bg-white/10"
          />
          <Button onClick={goToBed}>
            <Moon className="h-4 w-4" /> Ложусь спать
          </Button>
        </div>
      </Sheet>
    </>
  );
}
