import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { dateKeyUTC } from '../lib/time';
import { notifyPartner } from '../lib/push';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText } from './ui';

interface Entry {
  userId: string;
  dateKey: string;
  good: string;
  vent: string;
}

/** «Что порадовало / выбесило»: ответ партнёра виден после того, как ответишь сам(а). */
export default function Joys() {
  const { user, pair, partner, profile } = useApp();
  const today = dateKeyUTC();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [good, setGood] = useState('');
  const [vent, setVent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pairId = pair?.id;

  useEffect(() => {
    if (!pairId) return;
    return onSnapshot(collection(db, 'pairs', pairId, 'rituals'), (s) =>
      setEntries(
        s.docs
          .filter((d) => d.data().kind === 'joy' && d.data().dateKey === today)
          .map((d) => d.data() as Entry),
      ),
    );
  }, [pairId, today]);

  if (!user || !pair || !profile) return null;
  const mine = entries.find((e) => e.userId === user.uid);
  const theirs = entries.find((e) => e.userId !== user.uid);

  async function send() {
    if (!good.trim() && !vent.trim()) return setError('Напиши хотя бы одно поле');
    setBusy(true);
    setError('');
    try {
      await setDoc(doc(db, 'pairs', pair!.id, 'rituals', `joy_${today}_${user!.uid}`), {
        kind: 'joy', userId: user!.uid, dateKey: today,
        good: good.trim().slice(0, 300), vent: vent.trim().slice(0, 300),
        createdAt: serverTimestamp(),
      });
      void notifyPartner(partner?.uid, `📝 ${profile!.name} рассказал(а), как прошёл день`, 'joy', 3 * 3600_000);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  const Row = ({ e, who }: { e: Entry; who: string }) => (
    <div className="rounded-2xl bg-black/5 p-3 text-sm dark:bg-white/10">
      <div className="mb-1 text-xs opacity-60">{who}</div>
      {e.good && <p>😊 {e.good}</p>}
      {e.vent && <p className="mt-1">😤 {e.vent}</p>}
    </div>
  );

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="text-xs uppercase tracking-widest opacity-50">Как прошёл день</div>
      {!mine ? (
        <>
          <textarea
            value={good}
            onChange={(e) => setGood(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="😊 Что сегодня порадовало"
            className="w-full resize-none rounded-2xl bg-black/5 px-4 py-3 text-base outline-none placeholder:text-stone-400 dark:bg-white/10"
          />
          <textarea
            value={vent}
            onChange={(e) => setVent(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder="😤 Что выбесило — выпусти пар"
            className="w-full resize-none rounded-2xl bg-black/5 px-4 py-3 text-base outline-none placeholder:text-stone-400 dark:bg-white/10"
          />
          <Button loading={busy} onClick={send}>Отправить</Button>
          <p className="text-xs opacity-60">
            {theirs ? `${partner?.name ?? 'Партнёр'} уже ответил(а) — увидишь после своего ответа.` : 'Ответ партнёра появится здесь после твоего.'}
          </p>
        </>
      ) : (
        <>
          <Row e={mine} who="Ты" />
          {theirs ? <Row e={theirs} who={partner?.name ?? 'Партнёр'} /> : <p className="text-sm opacity-60">Ждём ответ партнёра…</p>}
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
