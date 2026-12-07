import { AnimatePresence, motion } from 'framer-motion';
import type { Phase } from '../lib/time';

export const PHASE_STYLE: Record<Phase, { gradient: string; dark: boolean }> = {
  morning: { gradient: 'linear-gradient(165deg,#ffd2a6 0%,#ffe6bd 45%,#fff4de 100%)', dark: false },
  day: { gradient: 'linear-gradient(165deg,#b9e0ff 0%,#e1f2ff 50%,#fbf8f2 100%)', dark: false },
  sunset: { gradient: 'linear-gradient(165deg,#ffa978 0%,#f08fb0 50%,#b9a5ec 100%)', dark: false },
  night: { gradient: 'linear-gradient(165deg,#0d1230 0%,#192045 55%,#25272f 100%)', dark: true },
};

/** Фон главного экрана: плавно «перетекает» при смене времени суток у партнёра. */
export default function Atmosphere({ phase }: { phase: Phase }) {
  return (
    <AnimatePresence initial={false}>
      <motion.div
        key={phase}
        className="fixed inset-0 -z-10"
        style={{ background: PHASE_STYLE[phase].gradient }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 1.6 }}
      />
    </AnimatePresence>
  );
}
