import { useState } from 'react';
import { motion } from 'framer-motion';
import DateIdeas from './DateIdeas';
import WatchParty from './WatchParty';
import Bingo from './Bingo';
import Boredom from './Boredom';
import Mission from './Mission';

const SECTIONS = [
  ['ideas', '🎲 Идеи'],
  ['games', '🎯 Игры'],
  ['cinema', '🎬 Кино'],
] as const;
type Sec = (typeof SECTIONS)[number][0];

/** Вкладка «Идеи»: три раздела вместо одной длинной ленты. */
export default function IdeasTab() {
  const [sec, setSec] = useState<Sec>(() => {
    try {
      return (localStorage.getItem('ideasSec') as Sec) || 'ideas';
    } catch {
      return 'ideas';
    }
  });
  const pick = (s: Sec) => {
    setSec(s);
    try {
      localStorage.setItem('ideasSec', s);
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <div className="glass grid grid-cols-3 rounded-2xl p-1">
        {SECTIONS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => pick(k)}
            className={`relative rounded-xl py-2 text-sm font-semibold transition ${sec === k ? '' : 'opacity-55'}`}
          >
            {sec === k && (
              <motion.span
                layoutId="ideasPill"
                className="absolute inset-0 rounded-xl bg-white shadow-[0_4px_12px_-4px_rgba(60,40,90,.3)] dark:bg-white/20"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      {sec === 'ideas' && <DateIdeas />}
      {sec === 'games' && (
        <>
          <Mission />
          <Bingo />
          <Boredom />
        </>
      )}
      {sec === 'cinema' && <WatchParty />}
    </>
  );
}
