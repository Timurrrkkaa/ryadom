import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { db } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { hasVibrationApi, vibrate } from '../lib/hooks';
import { notifyPartner } from '../lib/push';
import { dateKeyUTC } from '../lib/time';
import { Card } from './ui';

interface Wave {
  id: number;
  x: number;
  y: number;
  mine: boolean;
}

export default function Pulse() {
  const { user, pair, partner, profile } = useApp();
  const areaRef = useRef<HTMLDivElement>(null);
  const [holding, setHolding] = useState(false);
  const [waves, setWaves] = useState<Wave[]>([]);
  const lastSeenMs = useRef<number | null>(null);
  const waveId = useRef(0);
  const beat = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const pos = useRef({ x: 0.5, y: 0.5 });

  const addWave = useCallback((x: number, y: number, mine: boolean) => {
    const id = ++waveId.current;
    setWaves((w) => [...w.slice(-6), { id, x, y, mine }]);
  }, []);

  // Входящий импульс партнёра (приходит через onSnapshot в AppContext)
  const lp = pair?.livePulse;
  useEffect(() => {
    if (!lp || !user || lp.activeBy === user.uid) return;
    const ms = lp.updatedAt?.toMillis?.();
    if (!ms || ms === lastSeenMs.current) return;
    lastSeenMs.current = ms;
    if (Date.now() - ms > 8000) return; // старый импульс при открытии приложения — игнорируем
    addWave(lp.x, lp.y, false);
    vibrate([40, 60, 40]);
  }, [lp, user, addWave]);

  const pairRef = pair ? doc(db, 'pairs', pair.id) : null;

  const send = useCallback(
    (extra: Record<string, unknown> = {}) => {
      if (!pairRef || !user) return;
      updateDoc(pairRef, {
        livePulse: { activeBy: user.uid, updatedAt: serverTimestamp(), x: pos.current.x, y: pos.current.y },
        ...extra,
      }).catch(() => {});
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pair?.id, user?.uid],
  );

  function point(e: React.PointerEvent) {
    const r = areaRef.current!.getBoundingClientRect();
    pos.current = {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  }

  function start(e: React.PointerEvent) {
    if (!pair) return;
    void notifyPartner(partner?.uid, `💗 ${profile?.name || 'Партнёр'} касается тебя`, 'pulse', 30_000);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    point(e);
    setHolding(true);
    if (hasVibrationApi) vibrate(20);
    const today = dateKeyUTC();
    send({
      pulseCountToday: pair.pulseDateKey === today ? increment(1) : 1,
      pulseDateKey: today,
    });
    addWave(pos.current.x, pos.current.y, true);
    beat.current = setInterval(() => {
      send();
      addWave(pos.current.x, pos.current.y, true);
      if (hasVibrationApi) vibrate(12);
    }, 800);
  }

  function move(e: React.PointerEvent) {
    if (holding) point(e);
  }

  function stop() {
    if (!holding) return;
    setHolding(false);
    if (hasVibrationApi) vibrate(15);
    clearInterval(beat.current);
    if (pairRef) updateDoc(pairRef, { livePulse: null }).catch(() => {});
  }

  useEffect(() => () => clearInterval(beat.current), []);

  const count = pair?.pulseDateKey === dateKeyUTC() ? pair.pulseCountToday : 0;

  return (
    <Card className="overflow-hidden p-0">
      <div
        ref={areaRef}
        className="relative flex h-72 touch-none select-none items-center justify-center overflow-hidden"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={stop}
        onPointerCancel={stop}
        // iPhone: «тик» срабатывает только из событий касания/клика, не из pointer-событий
        onTouchStart={() => {
          if (!hasVibrationApi) vibrate(20);
        }}
        onClick={() => {
          if (!hasVibrationApi) vibrate(15);
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <AnimatePresence>
          {waves.map((w) => (
            <motion.span
              key={w.id}
              className={`pointer-events-none absolute h-24 w-24 -translate-x-1/2 -translate-y-1/2 rounded-full ${w.mine ? 'bg-orange-300/40' : 'bg-rose-400/50'}`}
              style={{ left: `${w.x * 100}%`, top: `${w.y * 100}%` }}
              initial={{ scale: 0.2, opacity: 0.9 }}
              animate={{ scale: 5, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.6, ease: 'easeOut' }}
              onAnimationComplete={() => setWaves((all) => all.filter((x) => x.id !== w.id))}
            />
          ))}
        </AnimatePresence>

        {[1, 2, 3].map((i) => (
          <span
            key={i}
            aria-hidden
            className="pointer-events-none absolute rounded-full border border-rose-300/40"
            style={{ width: 144 + i * 56, height: 144 + i * 56, opacity: 0.7 - i * 0.18 }}
          />
        ))}
        <motion.div
          className="relative flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-orange-200 via-rose-300 to-violet-300"
          animate={{
            scale: holding ? 1.3 : [1, 1.04, 1],
            boxShadow: holding
              ? '0 0 80px 24px rgba(251,113,133,.55)'
              : '0 0 30px 6px rgba(251,146,160,.25)',
          }}
          transition={holding ? { type: 'spring', stiffness: 120, damping: 14 } : { duration: 3, repeat: Infinity }}
        >
          <Heart className="h-9 w-9 text-white/90" fill="currentColor" />
        </motion.div>

        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center"><span className="rounded-full bg-white/40 px-3.5 py-1.5 text-xs font-medium opacity-80 backdrop-blur dark:bg-white/10">
          {partner ? `Зажми, чтобы ${partner.name} почувствовал(а)` : 'Зажми, чтобы отправить касание'}
          {count > 0 && <span> · сегодня {count}</span>}
        </span></div>
      </div>
    </Card>
  );
}
