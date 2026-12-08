import { useEffect, useRef, useState } from 'react';
import { addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';
import { Eraser, Music, PenLine, Plus, StickyNote } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { canvasToBlob } from '../lib/image';
import { saveMedia } from '../lib/media';
import { errMsg } from '../lib/errors';
import { notifyPartner } from '../lib/push';
import type { CanvasItem } from '../types';
import { Button, Card, ErrorText, Input, Sheet } from './ui';

const NOTE_COLORS = ['#fde68a', '#fecdd3', '#bae6fd', '#bbf7d0', '#ddd6fe'];
const INK = ['#2b2b2b', '#e11d48', '#2563eb', '#16a34a', '#d97706'];
const SIZE = 720;

function SketchPad({ onSave, busy }: { onSave: (b: Blob) => void; busy: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [color, setColor] = useState(INK[0]);
  const [dirty, setDirty] = useState(false);

  const clear = () => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fffaf3';
    ctx.fillRect(0, 0, c.width, c.height);
    setDirty(false);
  };
  useEffect(clear, []);

  const pt = (e: React.PointerEvent) => {
    const c = ref.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height };
  };

  function down(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drawing.current = true;
    last.current = pt(e);
    draw(last.current, last.current);
  }
  function move(e: React.PointerEvent) {
    if (!drawing.current || !last.current) return;
    const p = pt(e);
    draw(last.current, p);
    last.current = p;
  }
  function draw(a: { x: number; y: number }, b: { x: number; y: number }) {
    const ctx = ref.current!.getContext('2d')!;
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    setDirty(true);
  }

  return (
    <div className="flex flex-col gap-3">
      <canvas
        ref={ref}
        width={SIZE}
        height={SIZE}
        className="aspect-square w-full touch-none rounded-3xl shadow-soft"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <div className="flex items-center gap-2">
        {INK.map((c) => (
          <button
            key={c}
            onClick={() => setColor(c)}
            className={`h-9 w-9 rounded-full ${color === c ? 'ring-2 ring-offset-2 ring-stone-500' : ''}`}
            style={{ background: c }}
            aria-label="Цвет"
          />
        ))}
        <button onClick={clear} className="ml-auto rounded-full bg-black/5 p-2.5 dark:bg-white/10" aria-label="Очистить">
          <Eraser className="h-4 w-4" />
        </button>
      </div>
      <Button
        loading={busy}
        disabled={!dirty}
        onClick={async () => onSave(await canvasToBlob(ref.current!, 0.8))}
      >
        Отправить скетч
      </Button>
    </div>
  );
}

function normalizeUrl(u: string): string {
  const t = u.trim();
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

export default function Board() {
  const { user, pair, partner, profile } = useApp();
  const [item, setItem] = useState<CanvasItem | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'sketch' | 'note' | 'song'>('sketch');
  const [noteText, setNoteText] = useState('');
  const [noteColor, setNoteColor] = useState(NOTE_COLORS[0]);
  const [songTitle, setSongTitle] = useState('');
  const [songUrl, setSongUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pairId = pair?.id;
  useEffect(() => {
    if (!pairId) return;
    const q = query(collection(db, 'pairs', pairId, 'canvasItems'), orderBy('createdAt', 'desc'), limit(1));
    return onSnapshot(q, (s) => {
      const d = s.docs[0];
      setItem(d ? ({ id: d.id, ...d.data() } as CanvasItem) : null);
    });
  }, [pairId]);

  async function add(type: CanvasItem['type'], content: string, meta: Record<string, string> = {}) {
    if (!pairId || !user) return;
    setBusy(true);
    setError('');
    try {
      await addDoc(collection(db, 'pairs', pairId, 'canvasItems'), {
        authorId: user.uid,
        type,
        content,
        meta,
        createdAt: serverTimestamp(),
      });
      const who = profile?.name || 'Партнёр';
      void notifyPartner(
        partner?.uid,
        type === 'sketch' ? `✏️ ${who} нарисовал(а) скетч` : type === 'note' ? `🗒 ${who} оставил(а) записку` : `🎵 ${who} поделился(ась) песней: ${content}`,
        'board',
      );
      setOpen(false);
      setNoteText('');
      setSongTitle('');
      setSongUrl('');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendSketch(blob: Blob) {
    if (!pairId) return;
    setBusy(true);
    try {
      const url = await saveMedia(`pairs/${pairId}/sketches/${Date.now()}`, blob);
      await add('sketch', url);
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  }

  const author = item ? (item.authorId === user?.uid ? profile?.name : partner?.name) : '';

  return (
    <>
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm opacity-60">Общий стол{item && author ? ` · ${author}` : ''}</span>
          <button onClick={() => setOpen(true)} className="rounded-full bg-black/5 p-2 dark:bg-white/10" aria-label="Добавить">
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {!item && <p className="py-6 text-center text-sm opacity-50">Оставь скетч, записку или песню дня</p>}

        {item?.type === 'sketch' && (
          <img src={item.content} alt="Скетч" draggable={false} className="aspect-square w-full rounded-2xl object-cover" />
        )}
        {item?.type === 'note' && (
          <div
            className="min-h-32 rounded-2xl p-5 text-lg leading-snug text-stone-800 shadow-sm"
            style={{ background: item.meta?.color || NOTE_COLORS[0], transform: 'rotate(-1deg)' }}
          >
            {item.content}
          </div>
        )}
        {item?.type === 'song' && (
          <a
            href={item.meta?.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-4 rounded-2xl bg-black/5 p-4 dark:bg-white/10"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-300 to-rose-300 text-white">
              <Music className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs opacity-60">Песня дня</span>
              <span className="block truncate font-medium">{item.content}</span>
            </span>
          </a>
        )}
      </Card>

      <Sheet open={open} onClose={() => setOpen(false)} title="Положить на стол">
        <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-black/5 p-1 text-sm dark:bg-white/10">
          {(
            [
              ['sketch', PenLine, 'Скетч'],
              ['note', StickyNote, 'Записка'],
              ['song', Music, 'Песня'],
            ] as const
          ).map(([k, Icon, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2 ${tab === k ? 'bg-white shadow-sm dark:bg-white/20' : 'opacity-60'}`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          {tab === 'sketch' && <SketchPad onSave={sendSketch} busy={busy} />}

          {tab === 'note' && (
            <>
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                maxLength={200}
                rows={4}
                placeholder="Короткая записка…"
                className="w-full resize-none rounded-2xl p-4 text-lg text-stone-800 outline-none"
                style={{ background: noteColor }}
              />
              <div className="flex gap-2">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setNoteColor(c)}
                    className={`h-9 w-9 rounded-full ${noteColor === c ? 'ring-2 ring-offset-2 ring-stone-500' : ''}`}
                    style={{ background: c }}
                    aria-label="Цвет стикера"
                  />
                ))}
              </div>
              <Button loading={busy} disabled={!noteText.trim()} onClick={() => add('note', noteText.trim(), { color: noteColor })}>
                Приклеить
              </Button>
            </>
          )}

          {tab === 'song' && (
            <>
              <Input maxLength={80} placeholder="Название трека" value={songTitle} onChange={(e) => setSongTitle(e.target.value)} />
              <Input type="url" inputMode="url" placeholder="Ссылка на стриминг" value={songUrl} onChange={(e) => setSongUrl(e.target.value)} />
              <Button
                loading={busy}
                disabled={!songTitle.trim() || !songUrl.trim()}
                onClick={() => add('song', songTitle.trim(), { url: normalizeUrl(songUrl) })}
              >
                Поделиться
              </Button>
            </>
          )}
          <ErrorText>{error}</ErrorText>
        </div>
      </Sheet>
    </>
  );
}
