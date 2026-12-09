import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { signOut } from 'firebase/auth';
import { CalendarHeart, Heart, Images, LogOut, Map as MapIcon, Settings, Sparkles } from 'lucide-react';
import { auth } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { hapticDiagnose, useNow } from '../lib/hooks';
import { syncPush } from '../lib/push';
import { browserTz, hourIn, phaseFor } from '../lib/time';
import Atmosphere, { PHASE_STYLE } from '../components/Atmosphere';
import Presence from '../components/Presence';
import Meeting from '../components/Meeting';
import Pulse from '../components/Pulse';
import Board from '../components/Board';
import Daily from '../components/Daily';
import Moments from '../components/Moments';
import Garden, { useGardenSync } from '../components/Garden';
import { lazy, Suspense } from 'react';
import DateIdeas from '../components/DateIdeas';
import Boredom from '../components/Boredom';
import Joys from '../components/Joys';
import SplitDay from '../components/SplitDay';
import Wishlist from '../components/Wishlist';
import WatchParty from '../components/WatchParty';
import Bingo from '../components/Bingo';
import NightNote from '../components/NightNote';
import Notifier from '../components/Notifier';
import NotifyPrompt from '../components/NotifyPrompt';
import ProfileForm from '../components/ProfileForm';
import InviteCard from '../components/InviteCard';
import { Button, Sheet } from '../components/ui';

const PlacesMap = lazy(() => import('../components/PlacesMap'));

type Tab = 'today' | 'question' | 'ideas' | 'map' | 'archive';

const TABS: [Tab, typeof Heart, string][] = [
  ['today', Heart, 'Сейчас'],
  ['question', CalendarHeart, 'День'],
  ['ideas', Sparkles, 'Идеи'],
  ['map', MapIcon, 'Карта'],
  ['archive', Images, 'Архив'],
];

export default function Shell() {
  const { user, partner, profile, pair } = useApp();
  const now = useNow(30_000);
  const [tab, setTab] = useState<Tab>('today');
  const [settings, setSettings] = useState(false);
  const [hapticLines, setHapticLines] = useState<string[] | null>(null);
  useGardenSync();

  // Если уведомления разрешены — держим push-подписку устройства актуальной
  useEffect(() => {
    if (user) syncPush(user.uid, profile?.pushSub).catch(() => {});
  }, [user?.uid, profile?.pushSub]); // eslint-disable-line react-hooks/exhaustive-deps

  // Атмосфера определяется местным временем партнёра (если профиль ещё не загрузился — своим)
  const tz = partner?.timezone || profile?.timezone || browserTz();
  const phase = phaseFor(hourIn(tz, now));
  const dark = PHASE_STYLE[phase].dark;

  return (
    <div className={`${dark ? 'dark text-stone-100' : 'text-stone-800'} h-full transition-colors duration-1000`}>
      <Atmosphere phase={phase} />
      <Notifier tab={tab} />

      <div className="pt-safe mx-auto flex h-full max-w-md flex-col">
        <header className="flex items-center justify-between px-5 pb-2 pt-4">
          <div>
            <div className="eyebrow">Рядом с</div>
            <h1 className="font-display text-[28px] font-semibold leading-tight tracking-tight">{partner ? partner.name : 'Рядом'}</h1>
          </div>
          <button onClick={() => setSettings(true)} className="glass rounded-full p-3" aria-label="Настройки">
            <Settings className="h-5 w-5" />
          </button>
        </header>

        <main className="pb-nav flex-1 overflow-y-auto overscroll-contain px-5 pt-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              className="flex flex-col gap-4"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              {tab === 'today' && (
                <>
                  <NotifyPrompt />
                  <NightNote />
                  <Presence />
                  <Pulse />
                  <Garden />
                  <Meeting />
                  <Board />
                </>
              )}
              {tab === 'question' && (
                <>
                  <Daily />
                  <SplitDay />
                  <Joys />
                </>
              )}
              {tab === 'ideas' && (
                <>
                  <WatchParty />
                  <Bingo />
                  <DateIdeas />
                  <Boredom />
                </>
              )}
              {tab === 'map' && (
                <>
                  <Suspense fallback={null}>
                    <PlacesMap />
                  </Suspense>
                  <Wishlist />
                </>
              )}
              {tab === 'archive' && <Moments />}
            </motion.div>
          </AnimatePresence>
        </main>

        <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md px-5">
          <div className="glass mb-3 grid grid-cols-5 rounded-[1.75rem] p-1.5">
            {TABS.map(([k, Icon, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`relative flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[10.5px] font-semibold transition ${tab === k ? '' : 'opacity-55'}`}
              >
                {tab === k && (
                  <motion.span
                    layoutId="navpill"
                    className="absolute inset-0 rounded-2xl bg-white shadow-[0_6px_16px_-6px_rgba(60,40,90,.35)] dark:bg-white/20"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon className="relative h-5 w-5" strokeWidth={tab === k ? 2.4 : 1.8} />
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>

      <Sheet open={settings} onClose={() => setSettings(false)} title="Настройки">
        <div className="flex flex-col gap-6">
          <ProfileForm onSaved={() => setSettings(false)} />
          <div>
            <div className="mb-3 text-sm opacity-60">Уведомления</div>
            <NotifyPrompt compact />
          </div>
          <div className="flex flex-col gap-3">
            <Button variant="soft" onClick={() => setHapticLines(hapticDiagnose())}>
              📳 Проверить вибрацию
            </Button>
            {hapticLines && (
              <ul className="flex flex-col gap-1 rounded-2xl bg-black/5 p-3 text-xs dark:bg-white/10">
                {hapticLines.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
          </div>
          {pair && (
            <div>
              <div className="mb-3 text-sm opacity-60">Код комнаты</div>
              <InviteCard code={pair.inviteCode} />
            </div>
          )}
          <Button variant="soft" onClick={() => signOut(auth)}>
            <LogOut className="h-4 w-4" /> Выйти
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
