import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, where } from 'firebase/firestore';
import { Camera, Check } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { canvasToBlob, compressImage } from '../lib/image';
import { MAX_INLINE_BYTES, MEDIA_BACKEND, saveMedia } from '../lib/media';
import { distanceKm, formatKm } from '../lib/geo';
import { renderSplitCard, type CardShot } from '../lib/splitCard';
import { notifyPartner } from '../lib/push';
import { fetchWeather } from '../lib/weather';
import { dateKeyUTC } from '../lib/time';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText } from './ui';

interface Shot extends CardShot {
  id: string;
  authorId: string;
}

const savedKey = (d: string) => `splitSaved-${d}`;
const wasSaved = (d: string) => {
  try {
    return localStorage.getItem(savedKey(d)) === '1';
  } catch {
    return false;
  }
};

export default function SplitDay() {
  const { user, pair, profile, partner } = useApp();
  const today = dateKeyUTC();
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(() => wasSaved(today));
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);

  const pairId = pair?.id;
  useEffect(() => {
    if (!pairId) return;
    const q = query(collection(db, 'pairs', pairId, 'moments'), where('split', '==', today));
    return onSnapshot(q, (s) =>
      setShots(
        s.docs.map((d) => {
          const x = d.data();
          return { id: d.id, authorId: x.authorId, url: x.mediaUrl, city: x.locationCity ?? '', temp: x.temp ?? null } as Shot;
        }),
      ),
    );
  }, [pairId, today]);

  const mine = shots.find((s) => s.authorId === user?.uid);
  const theirs = shots.find((s) => s.authorId !== user?.uid);
  const km = profile && partner ? distanceKm(profile.lat, profile.lon, partner.lat, partner.lon) : 0;
  const dateText = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

  // порядок на открытке одинаков у обоих: сверху — тот, кто создал комнату
  const ordered = (): [Shot, Shot] | null => {
    if (!mine || !theirs || !pair) return null;
    return pair.members[0] === mine.authorId ? [mine, theirs] : [theirs, mine];
  };

  const mineUrl = mine?.url;
  const theirUrl = theirs?.url;
  useEffect(() => {
    const o = ordered();
    if (!o || !cvRef.current) return;
    renderSplitCard(cvRef.current, o[0], o[1], km, dateText).catch((e) => setError(errMsg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineUrl, theirUrl, km, dateText]);

  if (!user || !pair || !profile) return null;

  async function pick(file?: File) {
    if (!file || !pair || !user || !profile) return;
    setBusy(true);
    setError('');
    try {
      const blob = await compressImage(file, 900, 0.8);
      let temp: number | null = null;
      try {
        temp = (await fetchWeather(profile.lat, profile.lon)).temp;
      } catch {
        /* без температуры */
      }
      const url = await saveMedia(`pairs/${pair.id}/split/${today}_${user.uid}`, blob);
      if (mine) await deleteDoc(doc(db, 'pairs', pair.id, 'moments', mine.id));
      await addDoc(collection(db, 'pairs', pair.id, 'moments'), {
        authorId: user.uid,
        type: 'photo',
        mediaUrl: url,
        caption: null,
        locationCity: profile.city,
        split: today,
        temp,
        createdAt: serverTimestamp(),
      });
      void notifyPartner(partner?.uid, `🌤 ${profile.name} добавил(а) кадр дня`, 'split');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function saveCard() {
    const o = ordered();
    if (!o || !cvRef.current || !pair || !user) return;
    setSaving(true);
    setError('');
    try {
      let q = 0.82;
      let blob = await canvasToBlob(cvRef.current, q);
      while (MEDIA_BACKEND === 'firestore' && blob.size > MAX_INLINE_BYTES && q > 0.4) {
        q -= 0.12;
        blob = await canvasToBlob(cvRef.current, q);
      }
      const url = await saveMedia(`pairs/${pair.id}/cards/${today}`, blob);
      await addDoc(collection(db, 'pairs', pair.id, 'moments'), {
        authorId: user.uid,
        type: 'photo',
        mediaUrl: url,
        caption: `${o[0].city} ↔ ${o[1].city} · ${formatKm(km)}`,
        locationCity: '',
        createdAt: serverTimestamp(),
      });
      try {
        localStorage.setItem(savedKey(today), '1');
      } catch {
        /* ignore */
      }
      setSaved(true);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  const both = !!mine && !!theirs;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <div className="text-xs uppercase tracking-widest opacity-50">Кадр дня</div>
        <p className="mt-1 text-sm opacity-70">
          Небо, вид из окна или утренний кофе. Когда будут оба кадра, склеим их в одну открытку.
        </p>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />

      {both ? (
        <>
          <canvas ref={cvRef} className="w-full rounded-2xl shadow-soft" style={{ aspectRatio: '900 / 1125' }} />
          <div className="grid grid-cols-2 gap-3">
            <Button variant="soft" loading={busy} onClick={() => fileRef.current?.click()}>
              <Camera className="h-4 w-4" /> Заменить мой
            </Button>
            <Button loading={saving} disabled={saved} onClick={saveCard}>
              {saved ? (
                <>
                  <Check className="h-4 w-4" /> В архиве
                </>
              ) : (
                'В архив'
              )}
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {[mine, theirs].map((s, i) => (
              <div
                key={i}
                className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-black/5 text-center text-xs opacity-90 dark:bg-white/10"
              >
                {s ? (
                  <img src={s.url} alt="" draggable={false} className="h-full w-full object-cover" />
                ) : (
                  <span className="px-3 opacity-60">{i === 0 ? 'Твой кадр' : `Ждём ${partner?.name ?? 'партнёра'}`}</span>
                )}
              </div>
            ))}
          </div>
          <Button loading={busy} variant={mine ? 'soft' : 'primary'} onClick={() => fileRef.current?.click()}>
            <Camera className="h-4 w-4" /> {mine ? 'Заменить мой кадр' : 'Добавить мой кадр'}
          </Button>
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
