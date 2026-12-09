import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { Camera } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { compressImage } from '../lib/image';
import { saveMedia } from '../lib/media';
import { REWARDS, doneLines, gridFor, LINES } from '../lib/bingo';
import { weekIndex, weekKey } from '../lib/boredom';
import { notifyPartner } from '../lib/push';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText, Sheet } from './ui';

interface Shot {
  userId: string;
  cell: number;
  mediaUrl: string;
}

export default function Bingo() {
  const { user, pair, partner, profile } = useApp();
  const wk = weekKey();
  const grid = useMemo(() => gridFor(weekIndex(wk)), [wk]);
  const [shots, setShots] = useState<Shot[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const pairId = pair?.id;

  useEffect(() => {
    if (!pairId) return;
    return onSnapshot(query(collection(db, 'pairs', pairId, 'bingo'), where('week', '==', wk)), (s) =>
      setShots(s.docs.map((d) => d.data() as Shot)),
    );
  }, [pairId, wk]);

  if (!user || !pair || !profile) return null;
  const uid = user.uid;
  const mine = (c: number) => shots.find((s) => s.cell === c && s.userId === uid);
  const theirs = (c: number) => shots.find((s) => s.cell === c && s.userId !== uid);
  const myCells = new Set(shots.filter((s) => s.userId === uid).map((s) => s.cell));
  const theirCells = new Set(shots.filter((s) => s.userId !== uid).map((s) => s.cell));
  const bothCells = new Set([...myCells, ...theirCells]);
  const myLines = doneLines(myCells);
  const sharedLines = doneLines(bothCells);
  const wi = weekIndex(wk);

  async function pick(file?: File) {
    if (!file || open === null) return;
    const cell = open;
    setBusy(true);
    setError('');
    try {
      const blob = await compressImage(file, 520, 0.72);
      const url = await saveMedia(`pairs/${pair!.id}/bingo/${wk}_${cell}_${uid}`, blob);
      const before = doneLines(myCells).length;
      await setDoc(doc(db, 'pairs', pair!.id, 'bingo', `${wk}_${cell}_${uid}`), {
        week: wk, cell, userId: uid, mediaUrl: url, createdAt: serverTimestamp(),
      });
      const after = doneLines(new Set([...myCells, cell])).length;
      void notifyPartner(
        partner?.uid,
        after > before ? `🎉 ${profile!.name} закрыл(а) линию в фото-бинго!` : `📸 ${profile!.name} закрыл(а) клетку: ${grid[cell]}`,
        'bingo',
        after > before ? 0 : 20 * 60_000,
      );
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const inMyLine = new Set(myLines.flatMap((i) => LINES[i]));

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <div className="eyebrow">Охота за кадрами · неделя</div>
        <p className="mt-1 text-sm opacity-70">9 заданий на неделю. Закрывай клетки фото — за линию из трёх получишь награду.</p>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />

      <div className="grid grid-cols-3 gap-2">
        {grid.map((t, c) => {
          const m = mine(c);
          return (
            <button
              key={c}
              onClick={() => setOpen(c)}
              className={`relative aspect-square overflow-hidden rounded-2xl p-2 text-left text-[11px] font-semibold leading-tight transition active:scale-95 ${
                m ? 'text-white' : 'bg-black/[.06] ring-1 ring-inset ring-black/[.05] dark:bg-white/10 dark:ring-white/10'
              } ${inMyLine.has(c) ? 'ring-2 ring-emerald-400' : ''}`}
            >
              {m && <img src={m.mediaUrl} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
              {m && <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />}
              <span className="relative">{t}</span>
              {theirs(c) && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-white/80" />}
            </button>
          );
        })}
      </div>
      <p className="text-xs opacity-60">
        Зелёная рамка — твоя линия · розовая точка — {partner?.name ?? 'партнёр'} закрыл(а) эту клетку · {myCells.size}/9 у тебя, {theirCells.size}/9 у него/неё
      </p>

      {myLines.length > 0 && (
        <div className="rounded-2xl bg-emerald-400/15 p-3 text-sm">
          🎁 <b>Твоя награда</b>
          {myLines.map((i) => (
            <div key={i} className="mt-1">{REWARDS[(wi + i) % REWARDS.length]}</div>
          ))}
        </div>
      )}
      {sharedLines.length > 0 && (
        <div className="rounded-2xl bg-violet-400/15 p-3 text-sm">
          💞 <b>Общая линия на двоих</b>
          <div className="mt-1">Вместе вы закрыли {sharedLines.length} {sharedLines.length === 1 ? 'линию' : 'линии'} — устройте особенный созвон!</div>
        </div>
      )}
      <ErrorText>{error}</ErrorText>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open !== null ? grid[open] : ''}>
        {open !== null && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              {[mine(open), theirs(open)].map((s, i) => (
                <div key={i} className="flex flex-col gap-1">
                  <div className="aspect-square overflow-hidden rounded-2xl bg-black/5 dark:bg-white/10">
                    {s ? (
                      <img src={s.mediaUrl} alt="" draggable={false} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs opacity-50">пока пусто</div>
                    )}
                  </div>
                  <div className="text-center text-xs opacity-60">{i === 0 ? 'Ты' : partner?.name ?? 'Партнёр'}</div>
                </div>
              ))}
            </div>
            <Button loading={busy} onClick={() => fileRef.current?.click()}>
              <Camera className="h-4 w-4" /> {mine(open) ? 'Заменить моё фото' : 'Добавить фото'}
            </Button>
          </div>
        )}
      </Sheet>
    </Card>
  );
}
