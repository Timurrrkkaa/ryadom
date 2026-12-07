import { useState } from 'react';
import { Timestamp, doc, updateDoc } from 'firebase/firestore';
import { CalendarHeart } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { useNow } from '../lib/hooks';
import { toLocalInput } from '../lib/time';
import { Button, Card, Input, Sheet } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');

export default function Meeting() {
  const { pair } = useApp();
  const now = useNow(1000 * 20);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState('');
  if (!pair) return null;

  const target = pair.meetingDate?.toMillis();
  const start = pair.meetingStartDate?.toMillis();
  const left = target ? Math.max(0, target - now.getTime()) : 0;
  const days = Math.floor(left / 86400000);
  const hours = Math.floor((left % 86400000) / 3600000);
  const mins = Math.floor((left % 3600000) / 60000);
  const progress = target && start && target > start ? Math.min(1, Math.max(0, (now.getTime() - start) / (target - start))) : 0;
  const arrived = !!target && left === 0;

  function edit() {
    setTitle(pair!.meetingTitle ?? '');
    setWhen(toLocalInput(target ? new Date(target) : new Date(Date.now() + 7 * 86400000)));
    setOpen(true);
  }

  async function save() {
    if (!pair || !when) return;
    const date = new Date(when);
    const prevTarget = pair.meetingDate?.toMillis();
    // Начало ожидания — момент, когда дату задали (или пересчитали после прошлой встречи)
    const needsNewStart = !pair.meetingStartDate || !prevTarget || prevTarget < Date.now();
    await updateDoc(doc(db, 'pairs', pair.id), {
      meetingTitle: title.trim() || 'Встреча',
      meetingDate: Timestamp.fromDate(date),
      ...(needsNewStart ? { meetingStartDate: Timestamp.now() } : {}),
    });
    setOpen(false);
  }

  return (
    <>
      <Card className="p-5">
        <button onClick={edit} className="w-full text-left">
          {target ? (
            <>
              <div className="flex items-center justify-between text-sm opacity-60">
                <span className="flex items-center gap-2">
                  <CalendarHeart className="h-4 w-4" /> {pair.meetingTitle || 'Встреча'}
                </span>
                <span>{new Date(target).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</span>
              </div>
              {arrived ? (
                <div className="mt-3 text-3xl font-light">Вы вместе ✨</div>
              ) : (
                <div className="mt-3 flex items-baseline gap-1 font-light tabular-nums">
                  <span className="text-5xl">{pad(days)}</span>
                  <span className="mr-2 text-sm opacity-50">д</span>
                  <span className="text-5xl">{pad(hours)}</span>
                  <span className="mr-2 text-sm opacity-50">ч</span>
                  <span className="text-5xl">{pad(mins)}</span>
                  <span className="text-sm opacity-50">мин</span>
                </div>
              )}
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-300 to-rose-400 transition-all duration-700"
                  style={{ width: `${(arrived ? 1 : progress) * 100}%` }}
                />
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 py-1">
              <CalendarHeart className="h-6 w-6 opacity-60" />
              <div>
                <div className="font-medium">Назначить дату встречи</div>
                <div className="text-sm opacity-60">Будем считать дни вместе</div>
              </div>
            </div>
          )}
        </button>
      </Card>

      <Sheet open={open} onClose={() => setOpen(false)} title="Следующая встреча">
        <div className="flex flex-col gap-3">
          <Input maxLength={40} placeholder="Название (например, «Лиссабон»)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          <Button onClick={save}>Сохранить</Button>
        </div>
      </Sheet>
    </>
  );
}
