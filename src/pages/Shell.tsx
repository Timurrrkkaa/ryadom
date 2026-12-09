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
    <div className={`${dark ? 'dark' : ''} h-full text-stone-800 transition-colors duration-1000 dark:text-stone-100`}>
      <Atmosphere phase={phase} />
      <Notifier tab={tab} />

      <div className="pt-safe mx-auto flex h-full max-w-md flex-col">
        <header className="flex items-center justify-between px-5 pb-2 pt-4">
          <h1 className="text-xl font-semibold tracking-tight">{partner ? partner.name : 'Рядом'}</h1>
          <button onClick={() => setSettings(true)} className="rounded-full bg-white/50 p-2.5 backdrop-blur dark:bg-white/10" aria-label="Настройки">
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
          <div className="mb-3 grid grid-cols-5 rounded-3xl border border-white/40 bg-white/60 p-1.5 shadow-soft backdrop-blur-xl dark:border-white/10 dark:bg-white/10">
            {TABS.map(([k, Icon, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] transition ${tab === k ? 'bg-white shadow-sm dark:bg-white/20' : 'opacity-60'}`}
              >
                <Icon className="h-5 w-5" /> {label}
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
