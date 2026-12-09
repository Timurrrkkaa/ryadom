import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check, Plus, Trash2 } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { notifyPartner } from '../lib/push';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText, Input } from './ui';

interface Wish {
  id: string;
  authorId: string;
  text: string;
  done: boolean;
}

export default function Wishlist() {
  const { user, pair, partner, profile } = useApp();
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const pairId = pair?.id;

  useEffect(() => {
    if (!pairId) return;
    return onSnapshot(query(collection(db, 'pairs', pairId, 'wishes'), orderBy('createdAt', 'asc')), (s) =>
      setWishes(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Wish, 'id'>) }))),
    );
  }, [pairId]);

  if (!user || !pair || !profile) return null;
  const run = (p: Promise<unknown>) => p.catch((e) => setError(errMsg(e)));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    setError('');
    await run(addDoc(collection(db, 'pairs', pair!.id, 'wishes'), {
      authorId: user!.uid, text: t.slice(0, 120), done: false, createdAt: serverTimestamp(),
    }));
    void notifyPartner(partner?.uid, `✨ ${profile!.name} добавил(а) в список встречи: ${t.slice(0, 60)}`, 'wish', 30 * 60_000);
  }

  const left = wishes.filter((w) => !w.done);
  const done = wishes.filter((w) => w.done);

  const Item = ({ w }: { w: Wish }) => (
    <li className="flex items-center gap-3 rounded-2xl bg-black/5 px-3 py-2.5 dark:bg-white/10">
      <button
        aria-label="Отметить"
        onClick={() => run(updateDoc(doc(db, 'pairs', pair.id, 'wishes', w.id), { done: !w.done }))}
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${w.done ? 'border-emerald-400 bg-emerald-400 text-white' : 'border-stone-400'}`}
      >
        {w.done && <Check className="h-4 w-4" />}
      </button>
      <span className={`flex-1 text-sm ${w.done ? 'line-through opacity-50' : ''}`}>{w.text}</span>
      {w.authorId === user.uid && (
        <button aria-label="Удалить" onClick={() => run(deleteDoc(doc(db, 'pairs', pair.id, 'wishes', w.id)))}>
          <Trash2 className="h-4 w-4 opacity-40" />
        </button>
      )}
    </li>
  );

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div>
        <div className="text-xs uppercase tracking-widest opacity-50">Список на встречу</div>
        <p className="mt-1 text-sm opacity-70">Маленькие вещи, которые хочется сделать вместе. Отмечайте, когда сбылось.</p>
      </div>
      <form onSubmit={add} className="flex gap-2">
        <Input value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder="Например: сходить в то кафе" />
        <Button type="submit" aria-label="Добавить" className="px-4"><Plus className="h-5 w-5" /></Button>
      </form>
      {left.length > 0 && <ul className="flex flex-col gap-2">{left.map((w) => <Item key={w.id} w={w} />)}</ul>}
      {done.length > 0 && (
        <>
          <div className="text-xs opacity-50">Сбылось · {done.length}</div>
          <ul className="flex flex-col gap-2">{done.map((w) => <Item key={w.id} w={w} />)}</ul>
        </>
      )}
      {wishes.length === 0 && <p className="text-sm opacity-50">Пока пусто — добавь первое желание.</p>}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
