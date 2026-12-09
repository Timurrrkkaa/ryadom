import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { Clapperboard, Square } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { notifyPartner } from '../lib/push';
import { createAdapter, parseVideo, type Adapter, type PlayState, type VideoKind } from '../lib/watch';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText, Input } from './ui';

interface Session {
  url: string;
  kind: VideoKind;
  vid: string;
  state: PlayState;
  pos: number;
  by: string;
  rev: number;
  reaction?: { by: string; emoji: string; n: number } | null;
}

const EMOJIS = ['❤️', '😂', '🔥', '😮', '😢', '👏'];

interface Float {
  id: number;
  emoji: string;
  x: number;
}

function Player({ s, uid, onLocal, floats }: { s: Session; uid: string; onLocal: (st: PlayState, pos: number) => void; floats: Float[] }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const adapter = useRef<Adapter | null>(null);
  const ready = useRef(false);
  const lock = useRef(0);
  const playing = useRef(false);
  const latest = useRef(s);
  latest.current = s;
  const cb = useRef(onLocal);
  cb.current = onLocal;
  const [err, setErr] = useState('');

  const applyRemote = useCallback(async () => {
    const a = adapter.current;
    const r = latest.current;
    if (!a || !ready.current || r.by === uid) return;
    lock.current = Date.now() + 1800;
    const t = await a.time();
    if (Math.abs(t - r.pos) > 1.2) a.seek(r.pos);
    playing.current = r.state === 'playing';
    if (r.state === 'playing') a.play();
    else a.pause();
  }, [uid]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let dead = false;
    ready.current = false;
    setErr('');
    createAdapter(host, { kind: s.kind, vid: s.vid, url: s.url }, async (e) => {
      if (Date.now() < lock.current || !adapter.current) return;
      if (e === 'playing') playing.current = true;
      if (e === 'paused') playing.current = false;
      const t = await adapter.current.time();
      cb.current(playing.current ? 'playing' : 'paused', t);
    })
      .then((a) => {
        if (dead) return a.destroy();
        adapter.current = a;
        ready.current = true;
        void applyRemote();
      })
      .catch((e) => setErr(errMsg(e)));
    return () => {
      dead = true;
      ready.current = false;
      adapter.current?.destroy();
      adapter.current = null;
      host.innerHTML = '';
    };
  }, [s.kind, s.vid, s.url, applyRemote]);

  useEffect(() => {
    void applyRemote();
  }, [s.rev, applyRemote]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
      <div ref={hostRef} className="sync-host absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <AnimatePresence>
          {floats.map((f) => (
            <motion.div
              key={f.id}
              className="absolute bottom-3 text-4xl"
              style={{ left: `${f.x}%` }}
              initial={{ y: 0, opacity: 0, scale: 0.6 }}
              animate={{ y: -170, opacity: [0, 1, 1, 0], scale: 1.15 }}
              transition={{ duration: 2.4, ease: 'easeOut' }}
            >
              {f.emoji}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {err && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-white">{err}</div>}
    </div>
  );
}

export default function WatchParty() {
  const { user, pair, partner, profile } = useApp();
  const [s, setS] = useState<Session | null>(null);
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [floats, setFloats] = useState<Float[]>([]);
  const lastReaction = useRef<number | null>(null);
  const idc = useRef(0);
  const pairId = pair?.id;

  const spawn = useCallback((emoji: string) => {
    const id = ++idc.current;
    setFloats((f) => [...f, { id, emoji, x: 8 + Math.random() * 78 }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 2600);
  }, []);

  useEffect(() => {
    if (!pairId || !user) return;
    return onSnapshot(doc(db, 'pairs', pairId, 'watch', 'current'), (snap) => {
      if (!snap.exists()) {
        setS(null);
        lastReaction.current = null;
        return;
      }
      const d = snap.data() as Session;
      if (snap.metadata.hasPendingWrites && d.by === user.uid) {
        // собственная запись: плеер уже в нужном состоянии
      }
      setS(d);
      const r = d.reaction;
      if (r) {
        if (lastReaction.current !== null && r.n !== lastReaction.current && r.by !== user.uid) spawn(r.emoji);
        lastReaction.current = r.n;
      } else if (lastReaction.current === null) {
        lastReaction.current = 0;
      }
    });
  }, [pairId, user, spawn]);

  if (!user || !pair || !profile) return null;
  const ref = doc(db, 'pairs', pair.id, 'watch', 'current');

  async function start(e: React.FormEvent) {
    e.preventDefault();
    const v = parseVideo(link);
    if (!v) return setError('Нужна ссылка на YouTube, Vimeo или прямой https-файл (.mp4, .webm)');
    setBusy(true);
    setError('');
    try {
      await setDoc(ref, { ...v, state: 'paused', pos: 0, by: user!.uid, rev: Date.now(), reaction: null, updatedAt: serverTimestamp() });
      setLink('');
      void notifyPartner(partner?.uid, `🎬 ${profile!.name} включил(а) совместный кинозал`, 'watch', 10 * 60_000);
    } catch (er) {
      setError(errMsg(er));
    } finally {
      setBusy(false);
    }
  }

  const local = (state: PlayState, pos: number) => {
    updateDoc(ref, { state, pos, by: user.uid, rev: Date.now(), updatedAt: serverTimestamp() }).catch((er) => setError(errMsg(er)));
  };

  const react = (emoji: string) => {
    spawn(emoji);
    const n = Date.now();
    lastReaction.current = n;
    updateDoc(ref, { reaction: { by: user.uid, emoji, n } }).catch(() => {});
  };

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <div className="eyebrow">Совместный кинозал</div>
        {s && (
          <button
            className="flex items-center gap-1 text-xs opacity-60"
            onClick={() => deleteDoc(ref).catch((er) => setError(errMsg(er)))}
          >
            <Square className="h-3 w-3" /> Закончить
          </button>
        )}
      </div>

      {s ? (
        <>
          <Player s={s} uid={user.uid} onLocal={local} floats={floats} />
          <div className="grid grid-cols-6 gap-2">
            {EMOJIS.map((e) => (
              <button key={e} onClick={() => react(e)} className="rounded-2xl bg-black/[.06] py-2.5 text-2xl transition active:scale-90 dark:bg-white/10">
                {e}
              </button>
            ))}
          </div>
          <p className="text-xs opacity-60">
            Play, пауза и перемотка синхронны у вас обоих. На iPhone первый раз нажми ▶ сам(а) — Safari не даёт запускать видео без касания.
          </p>
          <form onSubmit={start} className="flex gap-2">
            <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Другое видео: вставь ссылку" inputMode="url" />
            <Button type="submit" variant="soft" loading={busy}>Сменить</Button>
          </form>
        </>
      ) : (
        <form onSubmit={start} className="flex flex-col gap-3">
          <p className="text-sm opacity-70">
            Вставьте ссылку на YouTube, Vimeo или прямой видеофайл — у обоих откроется один плеер, а реакции будут пролетать поверх видео.
          </p>
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" inputMode="url" />
          <Button type="submit" loading={busy} disabled={!link.trim()}>
            <Clapperboard className="h-4 w-4" /> Включить кинозал
          </Button>
        </form>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
