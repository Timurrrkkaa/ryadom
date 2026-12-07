import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { Heart } from 'lucide-react';
import { auth } from '../lib/firebase';
import { errMsg } from '../lib/errors';
import { Button, ErrorText, Input, Screen } from '../components/ui';

type Mode = 'login' | 'register' | 'link' | 'reset';

export default function Auth() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'login') await signInWithEmailAndPassword(auth, email.trim(), password);
      else if (mode === 'register') await createUserWithEmailAndPassword(auth, email.trim(), password);
      else if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo('Письмо для сброса пароля отправлено. Проверь почту, в том числе папку «Спам».');
      }
      else {
        await sendSignInLinkToEmail(auth, email.trim(), { url: window.location.origin + window.location.pathname, handleCodeInApp: true });
        localStorage.setItem('emailForSignIn', email.trim());
        setInfo('Ссылка отправлена. Открой её в том же браузере, где ты сейчас.');
      }
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  const tabs: [Mode, string][] = [
    ['login', 'Вход'],
    ['register', 'Регистрация'],
    ['link', 'По ссылке'],
  ];

  return (
    <Screen>
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/70 shadow-soft">
          <Heart className="h-7 w-7 text-rose-400" />
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Рядом</h1>
        <p className="text-stone-500">Тихое место для двоих, даже когда вы далеко друг от друга</p>
      </div>

      {mode === 'reset' ? (
        <div className="text-center">
          <h2 className="text-lg font-medium">Сброс пароля</h2>
          <p className="mt-1 text-sm text-stone-500">Пришлём на почту ссылку, чтобы задать новый пароль</p>
        </div>
      ) : (
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-black/5 p-1 text-sm">
        {tabs.map(([m, label]) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              setError('');
              setInfo('');
            }}
            className={`rounded-xl py-2 transition ${mode === m ? 'bg-white shadow-sm' : 'text-stone-500'}`}
          >
            {label}
          </button>
        ))}
      </div>
      )}

      <form onSubmit={submit} className="flex flex-col gap-3">
        <Input type="email" required autoComplete="email" placeholder="Почта" value={email} onChange={(e) => setEmail(e.target.value)} />
        {(mode === 'login' || mode === 'register') && (
          <Input
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder="Пароль"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        <ErrorText>{error}</ErrorText>
        {info && <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800">{info}</p>}
        <Button type="submit" loading={busy}>
          {mode === 'login' ? 'Войти' : mode === 'register' ? 'Создать аккаунт' : mode === 'reset' ? 'Отправить письмо' : 'Отправить ссылку'}
        </Button>
        {mode === 'login' && (
          <button type="button" onClick={() => { setMode('reset'); setError(''); setInfo(''); }} className="text-sm text-stone-500 underline-offset-4 active:underline">
            Забыли пароль?
          </button>
        )}
        {mode === 'reset' && (
          <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }} className="text-sm text-stone-500">
            ← Назад ко входу
          </button>
        )}
      </form>
    </Screen>
  );
}
