import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { Eye, EyeOff } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { missionFor } from '../lib/missions';
import { dateKeyUTC } from '../lib/time';
import { notifyPartner } from '../lib/push';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText } from './ui';

interface Done {
  userId: string;
  dateKey: string;
  text: string;
}

const shiftKey = (d: string, uid: string) => `missionShift-${d}-${uid}`;

export default function Mission() {
  const { user, pair, partner, profile } = useApp();
  const today = dateKeyUTC();
  const [done, setDone] = useState<Done[]>([]);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [shift, setShift] = useState(0);
  const pairId = pair?.id;
  const uid = user?.uid;

  useEffect(() => {
    if (!uid) return;
    try {
      setShift(Number(localStorage.getItem(shiftKey(today, uid)) ?? 0));
    } catch {
      /* ignore */
    }
  }, [uid, today]);

  useEffect(() => {
    if (!pairId) return;
    return onSnapshot(query(collection(db, 'pairs', pairId, 'rituals'), where('kind', '==', 'mission')), (s) =>
      setDone(s.docs.map((d) => d.data() as Done)),
    );
  }, [pairId]);

  if (!user || !pair || !profile) return null;
  const idx = Math.max(0, pair.members.indexOf(user.uid));
  const text = missionFor(today, idx, shift);
  const myDone = done.find((d) => d.userId === user.uid && d.dateKey === today);
  const reveals = done.filter((d) => d.userId !== user.uid).sort((a, b) => b.dateKey.localeCompare(a.dateKey)).slice(0, 3);

  async function finish() {
    setBusy(true);
    setError('');
    try {
      await setDoc(doc(db, 'pairs', pair!.id, 'rituals', `mission_${today}_${user!.uid}`), {
        kind: 'mission', userId: user!.uid, dateKey: today, text, createdAt: serverTimestamp(),
      });
      void notifyPartner(partner?.uid, `🕵️ ${profile!.name} выполнил(а) тайную миссию — загляни и узнай, какую!`, 'mission');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  function reroll() {
    const n = shift + 1;
    setShift(n);
    setShown(true);
    try {
      localStorage.setItem(shiftKey(today, user!.uid), String(n));
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <div className="eyebrow">🕵️ Тайная миссия дня</div>
          <div className="text-xs opacity-60">только для тебя</div>
        </div>
        {myDone ? (
          <div className="rounded-2xl bg-emerald-400/15 p-3 text-sm">
            ✅ Миссия выполнена! Партнёр уже видит, что это было.
            <div className="mt-1 opacity-70">«{myDone.text}»</div>
          </div>
        ) : (
          <>
            <button
              onClick={() => setShown((v) => !v)}
              className="relative min-h-[84px] rounded-2xl bg-gradient-to-br from-stone-800 to-stone-950 p-4 text-left text-white"
            >
              {shown ? (
                <p className="pr-6 text-[15px] font-medium leading-snug">{text}</p>
              ) : (
                <p className="text-sm opacity-70">Нажми, чтобы увидеть задание (убедись, что партнёр не смотрит в экран)</p>
              )}
              <span className="absolute right-3 top-3 opacity-60">{shown ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</span>
            </button>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="soft" disabled={shift >= 2} onClick={reroll}>
                Другая {shift >= 2 ? '(лимит)' : ''}
              </Button>
              <Button loading={busy} onClick={finish}>
                Миссия выполнена
              </Button>
            </div>
            <p className="text-xs opacity-60">Вечером нажми «Миссия выполнена» — и партнёр увидит, что ты задумал(а).</p>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </Card>

      {reveals.map((r) => (
        <Card key={r.dateKey} className="flex flex-col gap-1 p-4">
          <div className="eyebrow">🎭 Раскрытие · {new Date(r.dateKey + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })}</div>
          <p className="text-sm">
            <b>{partner?.name ?? 'Партнёр'}</b> выполнял(а) секретную миссию:
          </p>
          <p className="text-base font-medium">«{r.text}»</p>
          <p className="text-xs opacity-60">Заметил(а)? 😏</p>
        </Card>
      ))}
    </>
  );
}
