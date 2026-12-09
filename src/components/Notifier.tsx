import { useCallback, useEffect, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, type DocumentData } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { vibrate } from '../lib/hooks';
import { systemNotify } from '../lib/notify';

interface Toast {
  id: number;
  text: string;
}

/**
 * Уведомления о действиях партнёра: касание, скетч, записка, песня, фото, голос,
 * ответ на вопрос, новый статус. Внутри приложения — баннер сверху; если приложение
 * свёрнуто (но ещё живо) — системное уведомление, если пользователь его разрешил.
 */
export default function Notifier({ tab }: { tab: string }) {
  const { pair, partner, partnerId } = useApp();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const name = partner?.name || 'Партнёр';
  const nameRef = useRef(name);
  nameRef.current = name;

  const push = useCallback((text: string, tag: string) => {
    if (document.visibilityState === 'hidden') {
      systemNotify('Рядом', text, tag);
      return;
    }
    const id = ++nextId.current;
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
    vibrate(30);
  }, []);

  // Новые элементы от партнёра. Первый снимок — «базовый», о нём не уведомляем.
  const pairId = pair?.id;
  useEffect(() => {
    if (!pairId || !partnerId) return;
    const watch = (sub: string, describe: (d: DocumentData, who: string) => string | null, n = 5) => {
      let first = true;
      return onSnapshot(
        query(collection(db, 'pairs', pairId, sub), orderBy('createdAt', 'desc'), limit(n)),
        (s) => {
          if (first) {
            first = false;
            return;
          }
          s.docChanges().forEach((ch) => {
            if (ch.type !== 'added') return;
            const d = ch.doc.data({ serverTimestamps: 'estimate' });
            if ((d.authorId ?? d.userId) !== partnerId) return;
            const text = describe(d, nameRef.current);
            if (text) push(text, sub);
          });
        },
      );
    };
    const unsubs = [
      watch('canvasItems', (d, who) =>
        d.type === 'sketch'
          ? `✏️ ${who} нарисовал(а) скетч`
          : d.type === 'note'
            ? `🗒 ${who} оставил(а) записку`
            : `🎵 ${who} поделился(ась) песней: ${d.content}`,
      ),
      watch('moments', (d, who) =>
        d.split
          ? null // кадр дня: об этом уже пришло отдельное уведомление
          : d.type === 'voice'
            ? `🎙 ${who} записал(а) голосовую заметку`
            : `📷 ${who} добавил(а) фото`,
        1, // фото/голос весят много — следим только за самым новым
      ),
      watch('dailyAnswers', (_d, who) => `💬 ${who} ответил(а) на вопрос дня`),
    ];
    return () => unsubs.forEach((u) => u());
  }, [pairId, partnerId, push]);

  // Новый статус партнёра
  const prevStatus = useRef<string | null>(null);
  useEffect(() => {
    if (!partner) return;
    const key = `${partner.statusEmoji}|${partner.statusText}`;
    if (prevStatus.current !== null && prevStatus.current !== key) {
      push(`${partner.statusEmoji || '🙂'} ${partner.name}: ${partner.statusText || 'новый статус'}`, 'status');
    }
    prevStatus.current = key;
  }, [partner?.statusEmoji, partner?.statusText]); // eslint-disable-line react-hooks/exhaustive-deps

  // Касание сердца. На вкладке «Сейчас» его и так видно волной — баннер не нужен.
  const lp = pair?.livePulse;
  const lastMs = useRef<number | null>(null);
  const lastToast = useRef(0);
  useEffect(() => {
    if (!lp || lp.activeBy !== partnerId) return;
    const ms = lp.updatedAt?.toMillis?.();
    if (!ms || ms === lastMs.current) return;
    lastMs.current = ms;
    if (Date.now() - ms > 8000) return;
    if (tabRef.current === 'today' && document.visibilityState === 'visible') return;
    if (Date.now() - lastToast.current < 20000) return;
    lastToast.current = Date.now();
    push(`💗 ${nameRef.current} касается тебя`, 'pulse');
  }, [lp, partnerId, push]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            className="pointer-events-auto w-full max-w-md rounded-2xl bg-stone-900/90 px-4 py-3 text-left text-sm text-white shadow-soft backdrop-blur"
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
          >
            {t.text}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
