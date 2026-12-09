import { useRef, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { Dices, Send } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { notifyPartner } from '../lib/push';
import { errMsg } from '../lib/errors';
import { Button, Card, ErrorText } from './ui';

type Len = '15' | '60' | 'eve';

const IDEAS: { len: Len; text: string }[] = [
  { len: '15', text: 'Покажите друг другу 3 самые странные вещи в комнате прямо сейчас' },
  { len: '15', text: 'Соберите друг другу плейлист из 5 треков за 10 минут' },
  { len: '15', text: 'Угадайте по очереди: что партнёр ел сегодня на завтрак?' },
  { len: '15', text: 'Покажи вид из окна и расскажи, что в нём тебе нравится' },
  { len: '15', text: 'По очереди назовите по 5 мелочей, которые вы любите друг в друге' },
  { len: '15', text: 'Нарисуйте друг друга за 2 минуты — и покажите результат' },
  { len: '15', text: 'Расскажите самое смешное воспоминание этой недели' },
  { len: '15', text: 'Сделайте селфи с одинаковой гримасой и отправьте на стол' },
  { len: '60', text: 'Проведи экскурсию по своему району через камеру' },
  { len: '60', text: 'Готовьте один и тот же простой рецепт по видеосвязи' },
  { len: '60', text: 'Посмотрите одну серию одного сериала синхронно и обсудите' },
  { len: '60', text: 'Сыграйте в онлайн-игру на двоих (шахматы, «Крокодил», викторина)' },
  { len: '60', text: 'Устройте «вечер вопросов»: по 10 вопросов, которые вы ещё не задавали' },
  { len: '60', text: 'Составьте вместе список мест, куда поедете после встречи' },
  { len: '60', text: 'Прогуляйтесь по телефону: каждый идёт по своему городу и показывает его' },
  { len: '60', text: 'Напишите друг другу письма от руки и прочитайте вслух' },
  { len: 'eve', text: 'Кино-вечер: выберите фильм вместе, включите одновременно и не выключайте камеру' },
  { len: 'eve', text: 'Ужин при свечах по видеосвязи — нарядитесь и накройте стол' },
  { len: 'eve', text: 'Вечер настолок онлайн с домашними правилами и призом победителю' },
  { len: 'eve', text: 'Сделайте вместе альбом: каждый выбирает по 10 фото года и рассказывает истории' },
  { len: 'eve', text: 'Мини-путешествие: выберите город, изучите его на карте и «погуляйте» по улицам' },
  { len: 'eve', text: 'Вечер мечтаний: распишите идеальный день вместе, час за часом' },
  { len: 'eve', text: 'Караоке по видеосвязи: по три любимые песни от каждого' },
  { len: 'eve', text: 'Засыпайте вместе: оставьте звонок включённым и читайте вслух друг другу' },
];

const FILTERS: [Len | 'all', string][] = [
  ['all', 'Любое'],
  ['15', '15 минут'],
  ['60', '1 час'],
  ['eve', 'Весь вечер'],
];
const COLORS = ['#fde68a', '#fecdd3', '#bae6fd', '#bbf7d0', '#ddd6fe'];

export default function DateIdeas() {
  const { user, pair, partner, profile } = useApp();
  const [filter, setFilter] = useState<Len | 'all'>('all');
  const [idea, setIdea] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  const pool = () => IDEAS.filter((i) => filter === 'all' || i.len === filter);
  const pick = (exclude?: string | null) => {
    const list = pool().filter((i) => i.text !== exclude);
    return list[Math.floor(Math.random() * list.length)].text;
  };

  function spin() {
    if (spinning) return;
    setSpinning(true);
    setSent(false);
    setError('');
    let n = 0;
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      n++;
      setIdea(pick());
      if (n >= 12) {
        clearInterval(timer.current);
        setIdea((prev) => pick(prev));
        setSpinning(false);
      }
    }, 90);
  }

  async function send() {
    if (!pair || !user || !idea) return;
    try {
      await addDoc(collection(db, 'pairs', pair.id, 'canvasItems'), {
        authorId: user.uid,
        type: 'note',
        content: `💡 Давай сегодня: ${idea}`,
        meta: { color: COLORS[Math.floor(Math.random() * COLORS.length)] },
        createdAt: serverTimestamp(),
      });
      void notifyPartner(partner?.uid, `💡 ${profile?.name || 'Партнёр'} предлагает свидание`, 'board');
      setSent(true);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-5">
        <div className="mb-1 text-xs uppercase tracking-widest opacity-50">Свидание на расстоянии</div>
        <p className="text-sm opacity-70">Когда «ну как дела?» уже не хватает — крутани колесо идей.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`rounded-full px-3.5 py-2 text-sm ${filter === k ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900' : 'bg-black/5 dark:bg-white/10'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      <Card className="flex min-h-48 flex-col items-center justify-center gap-4 p-6 text-center">
        <AnimatePresence mode="wait">
          <motion.p
            key={idea ?? 'empty'}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.08 }}
            className={`text-xl leading-snug ${spinning ? 'opacity-60' : ''}`}
          >
            {idea ?? 'Нажми на кубики 🎲'}
          </motion.p>
        </AnimatePresence>
      </Card>

      <ErrorText>{error}</ErrorText>
      <div className="grid grid-cols-2 gap-3">
        <Button onClick={spin} disabled={spinning}>
          <Dices className="h-5 w-5" /> {idea ? 'Ещё' : 'Крутить'}
        </Button>
        <Button variant="soft" onClick={send} disabled={!idea || spinning || sent}>
          <Send className="h-4 w-4" /> {sent ? 'Отправлено ✓' : 'Предложить'}
        </Button>
      </div>
    </div>
  );
}
