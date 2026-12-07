import { useState } from 'react';
import { KeyRound, LogOut } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useApp } from '../context/AppContext';
import { joinRoom } from '../lib/pairing';
import { errMsg } from '../lib/errors';
import InviteCard from '../components/InviteCard';
import { Button, ErrorText, Input, Screen, Spinner } from '../components/ui';

export default function WaitingRoom() {
  const { user, pair } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function join() {
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      // Переходим в комнату партнёра; наша пустая комната остаётся без участников
      await joinRoom(user.uid, code);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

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

      <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-stone-400">
        <span className="h-px flex-1 bg-stone-300/60" /> или <span className="h-px flex-1 bg-stone-300/60" />
      </div>

      <div className="flex flex-col gap-3">
        <p className="text-center text-sm text-stone-500">Партнёр уже создал комнату? Введи его код</p>
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="K7M9P2"
          autoCapitalize="characters"
          autoCorrect="off"
          className="text-center font-mono text-2xl tracking-[.4em]"
        />
        <Button variant="soft" loading={busy} disabled={code.length !== 6} onClick={join}>
          <KeyRound className="h-5 w-5" /> Присоединиться по коду
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>

      <button onClick={() => signOut(auth)} className="mx-auto flex items-center gap-2 text-sm text-stone-500">
        <LogOut className="h-4 w-4" /> Выйти
      </button>
    </Screen>
  );
}
