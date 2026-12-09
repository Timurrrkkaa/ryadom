import { useEffect, useMemo, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { ChevronDown, Lock, Send } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { CATEGORY_LABEL, questionById, questionFor } from '../lib/questions';
import { dateKeyUTC } from '../lib/time';
import { errMsg } from '../lib/errors';
import { notifyPartner } from '../lib/push';
import type { DailyAnswer } from '../types';
import { Avatar, Button, Card, ErrorText } from './ui';

function Bubble({
  name,
  avatar,
  answer,
  hidden,
  waiting,
}: {
  name: string;
  avatar?: string;
  answer?: DailyAnswer;
  hidden?: boolean;
  waiting?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <Avatar url={avatar} name={name} size={36} />
      <div className="relative min-w-0 flex-1 rounded-2xl rounded-tl-md bg-black/5 px-4 py-3 dark:bg-white/10">
        <div className="mb-0.5 text-xs opacity-60">{name}</div>
        {waiting || !answer ? (
          <div className="text-sm opacity-50">Пока не ответил(а)…</div>
        ) : hidden ? (
          <>
            {/* Настоящий текст сюда не попадает — только заглушка под размытием */}
            <p aria-hidden className="select-none text-base blur-md">
              Здесь спрятан ответ, который откроется после твоего собственного
            </p>
            <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm font-medium">
              <Lock className="h-4 w-4" /> Сначала ответь сам(а)
            </div>
          </>
        ) : (
          <p className="whitespace-pre-wrap break-words text-base">{answer.answerText}</p>
        )}
      </div>
    </div>
  );
}

export default function Daily() {
  const { user, profile, pair, partner, partnerId } = useApp();
  const today = dateKeyUTC();
  const q = questionFor(today);
  const [answers, setAnswers] = useState<DailyAnswer[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPast, setShowPast] = useState(false);

  const pairId = pair?.id;
  useEffect(() => {
    if (!pairId) return;
    const qq = query(collection(db, 'pairs', pairId, 'dailyAnswers'), orderBy('createdAt', 'desc'), limit(120));
    return onSnapshot(qq, (s) => setAnswers(s.docs.map((d) => ({ id: d.id, ...d.data() }) as DailyAnswer)));
  }, [pairId]);

  const byDay = useMemo(() => {
    const m = new Map<string, DailyAnswer[]>();
    for (const a of answers) m.set(a.dateKey, [...(m.get(a.dateKey) ?? []), a]);
    return m;
  }, [answers]);

  if (!user || !pair || !profile) return null;

  const todays = byDay.get(today) ?? [];
  const mine = todays.find((a) => a.userId === user.uid);
  const theirs = todays.find((a) => a.userId === partnerId);
  const past = [...byDay.keys()].filter((k) => k !== today).sort().reverse();

  async function submit() {
    if (!pair || !user || !text.trim()) return;
    setBusy(true);
    setError('');
    try {
      await setDoc(doc(db, 'pairs', pair.id, 'dailyAnswers', `${today}_${user.uid}`), {
        dateKey: today,
        questionId: q.id,
        userId: user.uid,
        answerText: text.trim(),
        createdAt: serverTimestamp(),
      });
      setText('');
      void notifyPartner(partnerId, `💬 ${profile?.name || 'Партнёр'} ответил(а) на вопрос дня`, 'daily');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-6">
        <div className="eyebrow">{CATEGORY_LABEL[q.category]} · вопрос дня</div>
        <h2 className="mt-3 text-2xl font-medium leading-snug">{q.text}</h2>
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        {mine ? (
          <Bubble name={profile.name} avatar={profile.avatarUrl} answer={mine} />
        ) : (
          <>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              maxLength={600}
              placeholder="Твой ответ — партнёр увидит его только после того, как ответит сам(а)"
              className="w-full resize-none rounded-2xl bg-black/5 p-4 text-base outline-none placeholder:text-stone-400 dark:bg-white/10"
            />
            <ErrorText>{error}</ErrorText>
            <Button loading={busy} disabled={!text.trim()} onClick={submit}>
              <Send className="h-4 w-4" /> Отправить ответ
            </Button>
          </>
        )}
        <Bubble name={partner?.name ?? 'Партнёр'} avatar={partner?.avatarUrl} answer={theirs} hidden={!mine} />
      </Card>

      {past.length > 0 && (
        <div className="flex flex-col gap-3">
          <button
            onClick={() => setShowPast((v) => !v)}
            className="glass flex items-center justify-between rounded-2xl px-4 py-3.5 text-[15px] font-semibold active:scale-[.98]"
          >
            <span>{showPast ? 'Скрыть ответы прошлых дней' : `Показать ответы прошлых дней (${past.length})`}</span>
            <ChevronDown className={`h-5 w-5 transition-transform ${showPast ? 'rotate-180' : ''}`} />
          </button>
          {showPast && past.map((k) => {
            const list = byDay.get(k)!;
            const my = list.find((a) => a.userId === user.uid);
            const their = list.find((a) => a.userId === partnerId);
            const qn = questionById(list[0].questionId, k);
            return (
              <Card key={k} className="flex flex-col gap-3 p-4">
                <div>
                  <div className="text-xs opacity-50">
                    {new Date(k + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' })}
                  </div>
                  <div className="font-medium">{qn.text}</div>
                </div>
                {my && <Bubble name={profile.name} avatar={profile.avatarUrl} answer={my} />}
                {their && <Bubble name={partner?.name ?? 'Партнёр'} avatar={partner?.avatarUrl} answer={their} hidden={!my} />}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
