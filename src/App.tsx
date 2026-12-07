import { useApp } from './context/AppContext';
import { Splash } from './components/ui';
import Auth from './pages/Auth';
import ProfileSetup from './pages/ProfileSetup';
import PairSetup from './pages/PairSetup';
import WaitingRoom from './pages/WaitingRoom';
import Shell from './pages/Shell';

export default function App() {
  const { user, profile, pair, authReady, profileReady } = useApp();

  if (!authReady || (user && !profileReady)) return <Splash />;
  if (!user) return <Auth />;
  if (!profile) return <ProfileSetup />;
  if (!profile.pairId) return <PairSetup />;
  if (!pair) return <Splash />;
  if (pair.members.length < 2) return <WaitingRoom />;
  return <Shell />;
}
