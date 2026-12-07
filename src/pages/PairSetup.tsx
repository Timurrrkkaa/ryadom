import { useState } from 'react';
import { KeyRound, Plus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createRoom, joinRoom } from '../lib/pairing';
import { errMsg } from '../lib/errors';
import { Button, ErrorText, Input, Screen } from '../components/ui';

export default function PairSetup() {
  const { user, profile } = useApp();
  const [code, setCode] = useState(() => localStorage.getItem('pendingJoin') ?? '');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState('');

  async function run(kind: 'create' | 'join') {
    if (!user) return;
    setBusy(kind);
    setError('');
    try {
      if (kind === 'create') await createRoom(user.uid);
      else await joinRoom(user.uid, code);
      localStorage.removeItem('pendingJoin');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <div className="text-center">
        <h1 className="text-2xl font-semibold">Привет, {profile?.name}</h1>
        <p className="mt-1 text-stone-500">Создай комнату для двоих или присоединись к партнёру</p>
      </div>

      <Button loading={busy === 'create'} disabled={busy !== null} onClick={() => run('create')}>
        <Plus className="h-5 w-5" /> Создать комнату
      </Button>

      <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-stone-400">
        <span className="h-px flex-1 bg-stone-300/60" /> или <span className="h-px flex-1 bg-stone-300/60" />
      </div>

      <div className="flex flex-col gap-3">
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder="K7M9P2"
          autoCapitalize="characters"
          autoCorrect="off"
          className="text-center font-mono text-2xl tracking-[.4em]"
        />
        <Button variant="soft" loading={busy === 'join'} disabled={busy !== null || code.length !== 6} onClick={() => run('join')}>
          <KeyRound className="h-5 w-5" /> Присоединиться по коду
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
