import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { Cloud, CloudFog, CloudLightning, CloudRain, MapPin, Pencil, Snowflake, Sun } from 'lucide-react';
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

export default function Presence() {
  const { user, profile, partner } = useApp();
  const now = useNow(15000);
  const weather = useWeather(partner?.lat, partner?.lon);
  const [editing, setEditing] = useState(false);
  const [emoji, setEmoji] = useState(profile?.statusEmoji ?? '🙂');
  const [text, setText] = useState(profile?.statusText ?? '');

  if (!partner || !profile) return null;
  const tz = partner.timezone || 'UTC';
  const myTz = profile.timezone || browserTz();
  const last = partner.lastSeen?.toMillis?.();
  const online = last ? now.getTime() - last < 150_000 : false;
  const WIcon = weather ? ICONS[weather.kind] : Sun;

  async function saveStatus() {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), { statusEmoji: emoji, statusText: text.trim() });
    void notifyPartner(partner?.uid, `${emoji} ${profile?.name || 'Партнёр'}: ${text.trim() || 'новый статус'}`, 'status');
    setEditing(false);
  }

  return (
    <>
      <Card className="p-5">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Avatar url={partner.avatarUrl} name={partner.name} size={52} />
            <span
              className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${online ? 'bg-emerald-400' : 'bg-stone-300'}`}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-lg font-semibold">{partner.name}</div>
            <div className="flex items-center gap-1 text-sm opacity-60">
              <MapPin className="h-3.5 w-3.5" /> {partner.city}
              <span className="mx-1">·</span>
              {online ? 'в сети' : last ? agoLabel(now.getTime() - last) : 'не появлялся(ась)'}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-end justify-between">
          <div>
            <div className="text-5xl font-light tabular-nums tracking-tight">{formatClock(tz, now)}</div>
            <div className="mt-1 text-sm opacity-60">{diffLabel(myTz, tz, now)}</div>
          </div>
          <div className="flex items-center gap-2 text-right">
            <WIcon className="h-8 w-8 opacity-70" strokeWidth={1.5} />
            <div className="text-3xl font-light tabular-nums">{weather ? `${weather.temp}°` : '—'}</div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-black/5 px-4 py-3 dark:bg-white/10">
          <span className="text-2xl">{partner.statusEmoji || '🙂'}</span>
          <span className="flex-1 text-sm">{partner.statusText || 'Без статуса'}</span>
        </div>

        <button
          onClick={() => {
            setEmoji(profile.statusEmoji || '🙂');
            setText(profile.statusText || '');
            setEditing(true);
          }}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl py-2 text-sm opacity-60"
        >
          <Pencil className="h-3.5 w-3.5" /> Мой статус: {profile.statusEmoji} {profile.statusText || 'не задан'}
        </button>
      </Card>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Мой статус">
        <div className="flex flex-col gap-4">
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
          <Button onClick={saveStatus}>Сохранить</Button>
        </div>
      </Sheet>
    </>
  );
}
