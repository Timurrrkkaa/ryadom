import { useEffect } from 'react';
import { doc, runTransaction, updateDoc } from 'firebase/firestore';
import { motion } from 'framer-motion';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { dateKeyUTC } from '../lib/time';
import { Card } from './ui';

const dayNum = (k: string) => Math.floor(Date.parse(k + 'T00:00:00Z') / 86400000);

/**
 * Росток растёт, когда в один и тот же день заходили оба. Если несколько дней никого нет —
 * он не гибнет, а «засыпает» и просыпается, как только вы снова вместе.
 * Вызывается в Shell, чтобы присутствие отмечалось на любой вкладке.
 */
export function useGardenSync() {
  const { user, pair, partnerId } = useApp();
  const today = dateKeyUTC();
  const pairId = pair?.id;
  const mine = user ? pair?.activity?.[user.uid] : undefined;
  const theirs = partnerId ? pair?.activity?.[partnerId] : undefined;
  const counted = pair?.gardenCounted;

  // 1) отметить, что я сегодня здесь
  useEffect(() => {
    if (!pairId || !user || mine === today) return;
    updateDoc(doc(db, 'pairs', pairId), { [`activity.${user.uid}`]: today }).catch(() => {});
  }, [pairId, user, mine, today]);

  // 2) если сегодня оба здесь и день ещё не засчитан — засчитать (транзакция: ровно один раз)
  useEffect(() => {
    if (!pairId || !user || !partnerId) return;
    if (mine !== today || theirs !== today || counted === today) return;
    const ref = doc(db, 'pairs', pairId);
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const d = snap.data();
      if (!d || d.gardenCounted === today) return;
      if (d.activity?.[user.uid] !== today || d.activity?.[partnerId] !== today) return;
      tx.update(ref, { gardenGrowth: (d.gardenGrowth ?? 0) + 1, gardenCounted: today });
    }).catch(() => {});
  }, [pairId, user, partnerId, mine, theirs, counted, today]);
}

function Plant({ growth, asleep }: { growth: number; asleep: boolean }) {
  const stage = growth < 1 ? 0 : growth < 3 ? 1 : growth < 7 ? 2 : growth < 14 ? 3 : 4;
  const h = [0, 18, 32, 46, 54][stage];
  const topY = 100 - h;
  const leaves = [0, 2, 4, 6, 8][stage];
  const green = asleep ? '#9bb8a6' : '#6fcf97';
  const dark = asleep ? '#86a392' : '#4fb87c';

  return (
    <motion.svg
      viewBox="0 0 120 120"
      className="h-28 w-28 shrink-0"
      style={{ transformOrigin: '60px 100px', filter: asleep ? 'saturate(.5)' : undefined, opacity: asleep ? 0.75 : 1 }}
      animate={asleep ? { rotate: 0 } : { rotate: [-2.5, 2.5, -2.5] }}
      transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
    >
      <ellipse cx="60" cy="104" rx="30" ry="8" fill="#a98467" opacity=".55" />
      {stage === 0 ? (
        <ellipse cx="60" cy="100" rx="5" ry="3.5" fill="#8d6e53" />
      ) : (
        <>
          <path d={`M60 102 Q56 ${100 - h / 2} 60 ${topY}`} stroke={dark} strokeWidth="3.5" fill="none" strokeLinecap="round" />
          {Array.from({ length: leaves }).map((_, i) => {
            const y = 98 - (i / Math.max(1, leaves - 1)) * (h - 6) - 3;
            const left = i % 2 === 0;
            const x = left ? 52 : 68;
            return (
              <ellipse
                key={i}
                cx={x}
                cy={y}
                rx={9 - (i > 5 ? 2 : 0)}
                ry="4.2"
                fill={green}
                transform={`rotate(${left ? -28 : 28} ${x} ${y})`}
              />
            );
          })}
          {stage === 1 && <ellipse cx="60" cy={topY - 2} rx="5" ry="7" fill={green} />}
          {stage === 3 && [0, 1].map((i) => <circle key={i} cx={i ? 66 : 54} cy={topY + 2} r="3.2" fill="#f9a8d4" />)}
          {stage === 4 && (
            <g>
              {[0, 72, 144, 216, 288].map((a) => (
                <circle
                  key={a}
                  cx={60 + 9 * Math.cos((a * Math.PI) / 180)}
                  cy={topY - 3 + 9 * Math.sin((a * Math.PI) / 180)}
                  r="6.5"
                  fill={asleep ? '#e8c9d6' : '#f9a8d4'}
                />
              ))}
              <circle cx="60" cy={topY - 3} r="5" fill="#fde68a" />
            </g>
          )}
        </>
      )}
    </motion.svg>
  );
}

export default function Garden() {
  const { user, pair, partner, partnerId } = useApp();
  if (!pair || !user) return null;
  const today = dateKeyUTC();
  const growth = pair.gardenGrowth ?? 0;
  const mine = pair.activity?.[user.uid] === today;
  const theirs = !!partnerId && pair.activity?.[partnerId] === today;
  const sinceLast = pair.gardenCounted ? dayNum(today) - dayNum(pair.gardenCounted) : 0;
  const asleep = growth > 0 && sinceLast >= 2 && !(mine && theirs);

  const line = asleep
    ? '💤 Росток спит — зайдите вместе, и он проснётся'
    : mine && theirs
      ? 'Сегодня вы оба здесь ✓'
      : `Ждём ${partner?.name ?? 'партнёра'} — росток растёт, когда вы оба заходите в один день`;

  return (
    <Card className="flex items-center gap-4 p-4">
      <Plant growth={growth} asleep={asleep} />
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-widest opacity-50">Общий росток</div>
        <div className="mt-1 text-xl font-light">
          {growth === 0 ? 'Семечко' : `${growth} ${growth % 10 === 1 && growth % 100 !== 11 ? 'день' : growth % 10 >= 2 && growth % 10 <= 4 && (growth % 100 < 12 || growth % 100 > 14) ? 'дня' : 'дней'} вместе`}
        </div>
        <p className="mt-1 text-sm opacity-70">{line}</p>
      </div>
    </Card>
  );
}
