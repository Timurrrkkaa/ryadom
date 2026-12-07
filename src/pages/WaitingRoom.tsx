import { LogOut } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import InviteCard from '../components/InviteCard';
import { Screen, Spinner } from '../components/ui';

export default function WaitingRoom() {
  const { pair } = useApp();
  return (
    <Screen>
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Комната готова</h1>
        <p className="mt-1 text-stone-500">Отправь код или ссылку партнёру — как только он войдёт, всё откроется само</p>
      </div>
      <div className="rounded-3xl bg-white/60 p-6 shadow-soft">{pair && <InviteCard code={pair.inviteCode} />}</div>
      <div className="flex justify-center">
        <Spinner />
      </div>
      <button onClick={() => signOut(auth)} className="mx-auto flex items-center gap-2 text-sm text-stone-500">
        <LogOut className="h-4 w-4" /> Выйти
      </button>
    </Screen>
  );
}
