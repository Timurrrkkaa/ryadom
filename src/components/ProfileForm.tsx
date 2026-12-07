import { useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Camera, MapPin } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { compressImage } from '../lib/image';
import { saveMedia } from '../lib/media';
import { searchCity, type CityHit } from '../lib/weather';
import { errMsg } from '../lib/errors';
import { Avatar, Button, ErrorText, Input } from './ui';

export default function ProfileForm({ onSaved, submitLabel = 'Сохранить' }: { onSaved?: () => void; submitLabel?: string }) {
  const { user, profile } = useApp();
  const [name, setName] = useState(profile?.name ?? '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatarUrl ?? '');
  const [city, setCity] = useState<CityHit | null>(
    profile?.city
      ? { city: profile.city, label: profile.city, lat: profile.lat, lon: profile.lon, timezone: profile.timezone }
      : null,
  );
  const [query, setQuery] = useState(profile?.city ?? '');
  const [hits, setHits] = useState<CityHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Поиск города (Open-Meteo Geocoding) с задержкой ввода
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || q === city?.city) {
      setHits([]);
      return;
    }
    const id = setTimeout(() => {
      searchCity(q)
        .then(setHits)
        .catch(() => setHits([]));
    }, 350);
    return () => clearTimeout(id);
  }, [query, city]);

  async function pickAvatar(file?: File) {
    if (!file || !user) return;
    setError('');
    try {
      const blob = await compressImage(file, 256, 0.8);
      setAvatarUrl(await saveMedia(`users/${user.uid}/avatar`, blob));
    } catch (e) {
      setError(errMsg(e));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!city) return setError('Выбери город из списка — по нему считаются время и погода');
    setBusy(true);
    setError('');
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          name: name.trim(),
          avatarUrl,
          city: city.city,
          lat: city.lat,
          lon: city.lon,
          timezone: city.timezone,
          lastSeen: serverTimestamp(),
          ...(profile ? {} : { statusEmoji: '🙂', statusText: '', pairId: null }),
        },
        { merge: true },
      );
      onSaved?.();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <button type="button" onClick={() => fileRef.current?.click()} className="relative mx-auto">
        <Avatar url={avatarUrl} name={name} size={88} />
        <span className="absolute -bottom-1 -right-1 rounded-full bg-stone-900 p-2 text-white dark:bg-white dark:text-stone-900">
          <Camera className="h-4 w-4" />
        </span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickAvatar(e.target.files?.[0])} />

      <Input required maxLength={30} placeholder="Как тебя зовут" value={name} onChange={(e) => setName(e.target.value)} />

      <div className="relative">
        <MapPin className="pointer-events-none absolute left-4 top-4 h-5 w-5 text-stone-400" />
        <Input
          className="pl-12"
          placeholder="Твой город"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCity(null);
          }}
        />
        {hits.length > 0 && (
          <div className="mt-2 overflow-hidden rounded-2xl bg-white/80 shadow-soft dark:bg-white/10">
            {hits.map((h, i) => (
              <button
                type="button"
                key={`${h.lat}-${h.lon}-${i}`}
                onClick={() => {
                  setCity(h);
                  setQuery(h.city);
                  setHits([]);
                }}
                className="block w-full px-4 py-3 text-left text-sm active:bg-black/5"
              >
                {h.label}
                <span className="ml-2 text-xs text-stone-400">{h.timezone}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <ErrorText>{error}</ErrorText>
      <Button type="submit" loading={busy}>
        {submitLabel}
      </Button>
    </form>
  );
}
