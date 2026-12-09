import { useEffect, useMemo, useRef, useState } from 'react';
import { addDoc, collection, getCountFromServer, limit, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { Camera, Grid3x3, MapPin, Mic, Pause, Play, Plus, Rows3, Square, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { compressImage } from '../lib/image';
import { saveMedia } from '../lib/media';
import { errMsg } from '../lib/errors';
import { notifyPartner } from '../lib/push';
import type { Moment } from '../types';
import { Avatar, Button, Card, ErrorText, Input, Sheet } from './ui';

const MAX_SEC = 30;

/* ---------- Плеер голосовой заметки с «волной» ---------- */
function bars(seed: string, n = 36): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += Math.max(1, Math.floor(seed.length / 64))) {
    h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  }
  return Array.from({ length: n }, () => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return 0.25 + ((h >>> 0) % 1000) / 1000 * 0.75;
  });
}

function VoicePlayer({ src, duration }: { src: string; duration?: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const wave = useMemo(() => bars(src), [src]);

  function toggle() {
    const a = audio.current;
    if (!a) return;
    if (a.paused) a.play().catch(() => {});
    else a.pause();
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-black/5 p-3 dark:bg-white/10">
      <audio
        ref={audio}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          const d = isFinite(a.duration) && a.duration > 0 ? a.duration : duration || 0;
          setProgress(d ? a.currentTime / d : 0);
        }}
      />
      <button onClick={toggle} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-stone-900 text-white dark:bg-white dark:text-stone-900">
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
      <div className="flex h-10 flex-1 items-center gap-[3px]">
        {wave.map((v, i) => (
          <span
            key={i}
            className={`w-full rounded-full transition-colors ${i / wave.length < progress ? 'bg-rose-400' : 'bg-stone-400/50'}`}
            style={{ height: `${v * 100}%` }}
          />
        ))}
      </div>
      {duration ? <span className="text-xs tabular-nums opacity-60">0:{String(duration).padStart(2, '0')}</span> : null}
    </div>
  );
}

/* ---------- Запись голоса ---------- */
function Recorder({ onReady }: { onReady: (b: Blob, sec: number) => void }) {
  const [rec, setRec] = useState(false);
  const [sec, setSec] = useState(0);
  const [error, setError] = useState('');
  const mr = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const t0 = useRef(0);

  useEffect(
    () => () => {
      clearInterval(timer.current);
      mr.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function start() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
      // Небольшой битрейт: 30 секунд должны помещаться в документ Firestore
      const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 48000 });
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const took = Math.min(MAX_SEC, Math.max(1, Math.round((Date.now() - t0.current) / 1000)));
        onReady(new Blob(chunks.current, { type: r.mimeType || mime || 'audio/webm' }), took);
      };
      mr.current = r;
      t0.current = Date.now();
      r.start();
      setRec(true);
      setSec(0);
      timer.current = setInterval(() => {
        const s = Math.floor((Date.now() - t0.current) / 1000);
        setSec(s);
        if (s >= MAX_SEC) stop();
      }, 200);
    } catch {
      setError('Нет доступа к микрофону. Разреши его в настройках Safari/iOS.');
    }
  }

  function stop() {
    clearInterval(timer.current);
    setRec(false);
    if (mr.current && mr.current.state !== 'inactive') mr.current.stop();
  }

  return (
    <div className="flex flex-col items-center gap-3 py-4">
      <button
        onClick={rec ? stop : start}
        className={`flex h-20 w-20 items-center justify-center rounded-full text-white shadow-soft transition active:scale-95 ${rec ? 'animate-pulse bg-rose-500' : 'bg-stone-900'}`}
      >
        {rec ? <Square className="h-7 w-7" fill="currentColor" /> : <Mic className="h-8 w-8" />}
      </button>
      <div className="text-sm tabular-nums opacity-60">
        {rec ? `0:${String(sec).padStart(2, '0')} / 0:${MAX_SEC}` : `До ${MAX_SEC} секунд`}
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/* ---------- Экран архива ---------- */
export default function Moments() {
  const { user, pair, profile, partner } = useApp();
  const [items, setItems] = useState<Moment[]>([]);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'photo' | 'voice'>('photo');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [voice, setVoice] = useState<{ blob: Blob; sec: number; url: string } | null>(null);
  const [caption, setCaption] = useState('');
  const [place, setPlace] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [lim, setLim] = useState(15);
  const [view, setView] = useState<'feed' | 'grid'>(() => {
    try {
      return localStorage.getItem('archiveView') === 'grid' ? 'grid' : 'feed';
    } catch {
      return 'feed';
    }
  });
  const [viewer, setViewer] = useState<Moment | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [total, setTotal] = useState<number | null>(null);

  const pairId = pair?.id;
  useEffect(() => {
    if (!pairId) return;
    const q = query(collection(db, 'pairs', pairId, 'moments'), orderBy('createdAt', 'desc'), limit(lim));
    return onSnapshot(q, (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Moment)));
  }, [pairId, lim]);

  const chooseView = (v: 'feed' | 'grid') => {
    setView(v);
    try {
      localStorage.setItem('archiveView', v);
    } catch {
      /* ignore */
    }
  };

  // В галерее подгружаем сами, когда дошли до конца
  const hasMore = total !== null && items.length < total;
  useEffect(() => {
    if (view !== 'grid' || !hasMore || !sentinel.current) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setLim((n) => n + 30), { rootMargin: '400px' });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [view, hasMore, items.length]);

  // Общее число моментов (дешёвый запрос-счётчик) — чтобы знать, есть ли что догружать
  useEffect(() => {
    if (!pairId) return;
    getCountFromServer(collection(db, 'pairs', pairId, 'moments'))
      .then((c) => setTotal(c.data().count))
      .catch(() => {});
  }, [pairId, items.length]);

  function reset() {
    setFile(null);
    setPreview('');
    if (voice) URL.revokeObjectURL(voice.url);
    setVoice(null);
    setCaption('');
    setError('');
  }

  function openComposer(m: 'photo' | 'voice') {
    reset();
    setMode(m);
    setPlace(profile?.city ?? '');
    setOpen(true);
  }

  function pickFile(f?: File) {
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit() {
    if (!pairId || !user) return;
    setBusy(true);
    setError('');
    try {
      const id = `${Date.now()}`;
      let mediaUrl: string;
      let extra: Partial<Moment> = {};
      if (mode === 'photo') {
        if (!file) return;
        const blob = await compressImage(file, 1200, 0.82); // 1200 px по длинной стороне
        mediaUrl = await saveMedia(`pairs/${pairId}/moments/${id}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, blob);
      } else {
        if (!voice) return;
        const ext = voice.blob.type.includes('mp4') ? 'm4a' : 'webm';
        mediaUrl = await saveMedia(`pairs/${pairId}/moments/${id}.${ext}`, voice.blob);
        extra = { durationSec: voice.sec };
      }
      await addDoc(collection(db, 'pairs', pairId, 'moments'), {
        authorId: user.uid,
        type: mode,
        mediaUrl,
        caption: caption.trim() || null,
        locationCity: place.trim(),
        createdAt: serverTimestamp(),
        ...extra,
      });
      const who = profile?.name || 'Партнёр';
      void notifyPartner(partner?.uid, mode === 'voice' ? `🎙 ${who} записал(а) голосовую заметку` : `📷 ${who} добавил(а) фото`, 'moment');
      setOpen(false);
      reset();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const who = (id: string) => (id === user?.uid ? profile : partner);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Button variant="soft" onClick={() => openComposer('photo')}>
          <Camera className="h-5 w-5" /> Фото
        </Button>
        <Button variant="soft" onClick={() => openComposer('voice')}>
          <Mic className="h-5 w-5" /> Голос
        </Button>
      </div>

      <div className="glass grid grid-cols-2 rounded-2xl p-1 text-sm font-semibold">
        {([['feed', Rows3, 'Лента'], ['grid', Grid3x3, 'Все фото']] as const).map(([k, Icon, label]) => (
          <button
            key={k}
            onClick={() => chooseView(k)}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 transition ${view === k ? 'bg-white shadow-sm dark:bg-white/20' : 'opacity-55'}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {items.filter((m) => !m.split).length === 0 && (
        <Card className="p-8 text-center text-sm opacity-60">
          <Plus className="mx-auto mb-2 h-5 w-5" />
          Здесь будут ваши моменты — только для двоих
        </Card>
      )}

      {view === 'grid' && (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            {items
              .filter((m) => m.type === 'photo' && !m.split)
              .map((m) => (
                <button key={m.id} onClick={() => setViewer(m)} className="aspect-square overflow-hidden rounded-xl bg-black/5 active:scale-95 dark:bg-white/10">
                  <img src={m.mediaUrl} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />
                </button>
              ))}
          </div>
          <div ref={sentinel} className="h-1" />
        </>
      )}

      {view === 'feed' && items.filter((m) => !m.split).map((m) => {
        const a = who(m.authorId);
        const d = m.createdAt?.toDate?.();
        return (
          <Card key={m.id} className="overflow-hidden p-0">
            {m.type === 'photo' && <img src={m.mediaUrl} alt="" loading="lazy" draggable={false} className="w-full object-cover" />}
            <div className="flex flex-col gap-3 p-4">
              {m.type === 'voice' && <VoicePlayer src={m.mediaUrl} duration={m.durationSec} />}
              {m.caption && <p className="break-words text-base">{m.caption}</p>}
              <div className="flex items-center gap-2 text-xs opacity-60">
                <Avatar url={a?.avatarUrl} name={a?.name} size={22} />
                <span>{a?.name}</span>
                {m.locationCity && (
                  <span className="flex items-center gap-0.5">
                    · <MapPin className="h-3 w-3" /> {m.locationCity}
                  </span>
                )}
                {d && (
                  <span className="ml-auto">
                    {d.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
            </div>
          </Card>
        );
      })}

      {view === 'feed' && total !== null && items.length < total && (
        <Button variant="soft" onClick={() => setLim((n) => n + 15)}>
          Показать ещё · загружено {items.length} из {total}
        </Button>
      )}

      {viewer && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-black/92 backdrop-blur-sm" onClick={() => setViewer(null)}>
          <button className="absolute right-4 top-4 rounded-full bg-white/15 p-2.5 text-white" style={{ marginTop: 'env(safe-area-inset-top)' }} aria-label="Закрыть">
            <X className="h-5 w-5" />
          </button>
          <div className="flex flex-1 items-center justify-center p-3">
            <img src={viewer.mediaUrl} alt="" draggable={false} className="max-h-full max-w-full rounded-2xl object-contain" />
          </div>
          {(viewer.caption || viewer.locationCity) && (
            <div className="pb-sheet px-6 text-center text-sm text-white/90">
              {viewer.caption}
              {viewer.locationCity ? ` · 📍 ${viewer.locationCity}` : ''}
            </div>
          )}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title={mode === 'photo' ? 'Новый момент' : 'Голосовая заметка'}>
        <div className="flex flex-col gap-3">
          {mode === 'photo' ? (
            <>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
              {preview ? (
                <img src={preview} alt="" className="max-h-72 w-full rounded-2xl object-cover" />
              ) : (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex h-40 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 text-sm opacity-70"
                >
                  <Camera className="h-5 w-5" /> Выбрать или снять фото
                </button>
              )}
            </>
          ) : voice ? (
            <VoicePlayer src={voice.url} duration={voice.sec} />
          ) : (
            <Recorder
              onReady={(blob, sec) => setVoice({ blob, sec, url: URL.createObjectURL(blob) })}
            />
          )}
          <Input maxLength={140} placeholder="Подпись (необязательно)" value={caption} onChange={(e) => setCaption(e.target.value)} />
          <Input maxLength={60} placeholder="Город" value={place} onChange={(e) => setPlace(e.target.value)} />
          <ErrorText>{error}</ErrorText>
          <Button loading={busy} disabled={mode === 'photo' ? !file : !voice} onClick={submit}>
            Сохранить в архив
          </Button>
          {voice && (
            <Button variant="ghost" onClick={() => setVoice(null)}>
              Записать заново
            </Button>
          )}
        </div>
      </Sheet>
    </div>
  );
}
