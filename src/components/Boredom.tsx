import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { Check } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { CHALLENGES, DUELS, dayOfWeekIdx, weekIndex, weekKey } from '../lib/boredom';
import { notifyPartner } from '../lib/push';
import { errMsg } from '../lib/errors';
import { Card, ErrorText } from './ui';

interface Rit {
  id: string;
  kind: 'pick' | 'challenge';
  userId: string;
  card?: number;
  choice?: 0 | 1;
  days?: number[];
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export default function Boredom() {
  const { user, pair, partner, profile } = useApp();
  const [items, setItems] = useState<Rit[]>([]);
  const [error, setError] = useState('');
  const [skip, setSkip] = useState(0);
  const pairId = pair?.id;

  useEffect(() => {
    if (!pairId) return;
    return onSnapshot(collection(db, 'pairs', pairId, 'rituals'), (s) =>
      setItems(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Rit, 'id'>) }))),
    );
  }, [pairId]);

  if (!user || !pair || !profile) return null;
  const uid = user.uid;
  const picks = items.filter((i) => i.kind === 'pick');
  const myPick = (c: number) => picks.find((p) => p.card === c && p.userId === uid);
  const theirPick = (c: number) => picks.find((p) => p.card === c && p.userId !== uid);

  // Текущая карточка: первая, на которую я ещё не ответил (со сдвигом «пропустить»)
  const open = DUELS.map((_, i) => i).filter((i) => !myPick(i));
  const cur = open.length ? open[skip % open.length] : null;
  const done = DUELS.map((_, i) => i).filter((i) => myPick(i) && theirPick(i));
  const same = done.filter((i) => myPick(i)!.choice === theirPick(i)!.choice).length;
  const lastDone = done.slice(-3).reverse();

  async function choose(card: number, choice: 0 | 1) {
    setError('');
    try {
      await setDoc(doc(db, 'pairs', pair!.id, 'rituals', `pick_${card}_${uid}`), {
        kind: 'pick', userId: uid, card, choice, createdAt: serverTimestamp(),
      });
      if (theirPick(card)) void notifyPartner(partner?.uid, `🎯 ${profile!.name} ответил(а) на «${DUELS[card][0]} или ${DUELS[card][1]}»`, 'duel', 60_000);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  // Недельный вызов
  const wk = weekKey();
  const ch = CHALLENGES[weekIndex(wk) % CHALLENGES.length];
  const today = dayOfWeekIdx();
  const myCh = items.find((i) => i.id === `ch_${wk}_${uid}`);
  const theirCh = items.find((i) => i.kind === 'challenge' && i.id.startsWith(`ch_${wk}_`) && i.userId !== uid);
  const myDays = myCh?.days ?? [];
  const theirDays = theirCh?.days ?? [];

  async function toggleToday() {
    setError('');
    const next = myDays.includes(today) ? myDays.filter((d) => d !== today) : [...myDays, today];
    try {
      await setDoc(doc(db, 'pairs', pair!.id, 'rituals', `ch_${wk}_${uid}`), {
        kind: 'challenge', userId: uid, days: next, updatedAt: serverTimestamp(),
      });
      if (next.length > myDays.length) void notifyPartner(partner?.uid, `🔥 ${profile!.name} выполнил(а) вызов дня: ${ch.title}`, 'challenge', 3 * 3600_000);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-baseline justify-between">
          <div className="text-xs uppercase tracking-widest opacity-50">Выбери одно из двух</div>
          {done.length > 0 && <div className="text-xs opacity-60">Совпали: {same} из {done.length}</div>}
        </div>
        {cur != null ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              {([0, 1] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => choose(cur, c)}
                  className="flex min-h-[110px] items-center justify-center rounded-2xl bg-black/5 p-3 text-center text-lg font-medium transition active:scale-[.97] dark:bg-white/10"
                >
                  {DUELS[cur][c]}
                </button>
              ))}
            </div>
            <button className="text-xs opacity-50" onClick={() => setSkip((s) => s + 1)}>Другая карточка</button>
          </>
        ) : (
          <p className="text-sm opacity-70">Вы прошли все карточки 🎉 Скоро добавим новые.</p>
        )}
        {lastDone.map((i) => {
          const a = myPick(i)!.choice!;
          const b = theirPick(i)!.choice!;
          return (
            <div key={i} className="flex items-center justify-between rounded-2xl bg-black/5 px-3 py-2 text-sm dark:bg-white/10">
              <span>
                Ты: {DUELS[i][a]} · {partner?.name ?? 'Он/она'}: {DUELS[i][b]}
              </span>
              <span>{a === b ? '💞' : '🙃'}</span>
            </div>
          );
        })}
        {open.length > 0 && done.length === 0 && myPick(DUELS.findIndex((_, i) => !!myPick(i) && !theirPick(i))) && (
          <p className="text-xs opacity-60">Ответ партнёра увидишь, когда он ответит на эту же карточку.</p>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <div className="text-xs uppercase tracking-widest opacity-50">Вызов недели</div>
        <div>
          <div className="text-lg font-semibold">{ch.title}</div>
          <p className="text-sm opacity-70">{ch.hint}</p>
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-[11px]">
          {DAYS.map((d, i) => (
            <div key={d} className={`flex flex-col items-center gap-1 ${i === today ? 'font-semibold' : 'opacity-60'}`}>
              {d}
              <span className={`flex h-7 w-7 items-center justify-center rounded-full ${myDays.includes(i) ? 'bg-emerald-400/80 text-white' : 'bg-black/5 dark:bg-white/10'}`}>
                {myDays.includes(i) && <Check className="h-4 w-4" />}
              </span>
              <span className={`h-1.5 w-1.5 rounded-full ${theirDays.includes(i) ? 'bg-rose-400' : 'bg-transparent'}`} />
            </div>
          ))}
        </div>
        <p className="text-xs opacity-60">Зелёный — ты, розовая точка — {partner?.name ?? 'партнёр'}. Вместе: {myDays.filter((d) => theirDays.includes(d)).length} дн.</p>
        <button
          onClick={toggleToday}
          className={`rounded-2xl px-5 py-3.5 text-base font-medium transition active:scale-[.97] ${myDays.includes(today) ? 'bg-black/5 dark:bg-white/10' : 'bg-stone-900 text-white dark:bg-white dark:text-stone-900'}`}
        >
          {myDays.includes(today) ? 'Отменить отметку' : 'Сегодня сделано ✓'}
        </button>
        <ErrorText>{error}</ErrorText>
      </Card>
    </>
  );
}
