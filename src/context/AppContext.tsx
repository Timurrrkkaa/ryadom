import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  signInWithEmailLink,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type { Pair, UserProfile } from '../types';

interface Ctx {
  user: User | null;
  profile: UserProfile | null;
  pair: Pair | null;
  partner: UserProfile | null;
  partnerId: string | null;
  authReady: boolean;
  profileReady: boolean;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [pair, setPair] = useState<Pair | null>(null);
  const [partner, setPartner] = useState<UserProfile | null>(null);

  // Вход по Email Link (magic link)
  useEffect(() => {
    if (!isSignInWithEmailLink(auth, window.location.href)) return;
    let email = localStorage.getItem('emailForSignIn');
    if (!email) email = window.prompt('Подтверди почту, на которую пришла ссылка');
    if (!email) return;
    signInWithEmailLink(auth, email, window.location.href)
      .then(() => localStorage.removeItem('emailForSignIn'))
      .catch(() => {})
      .finally(() => window.history.replaceState({}, '', window.location.pathname));
  }, []);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setUser(u);
        setAuthReady(true);
        if (!u) {
          setProfile(null);
          setPair(null);
          setPartner(null);
          setProfileReady(false);
        }
      }),
    [],
  );

  const uid = user?.uid;

  // Мой профиль
  useEffect(() => {
    if (!uid) return;
    setProfileReady(false);
    return onSnapshot(
      doc(db, 'users', uid),
      (s) => {
        setProfile(s.exists() ? ({ ...(s.data() as Omit<UserProfile, 'uid'>), uid: s.id } as UserProfile) : null);
        setProfileReady(true);
      },
      () => setProfileReady(true),
    );
  }, [uid]);

  const pairId = profile?.pairId ?? null;

  // Документ пары
  useEffect(() => {
    if (!pairId) {
      setPair(null);
      return;
    }
    return onSnapshot(doc(db, 'pairs', pairId), (s) => {
      setPair(s.exists() ? ({ ...(s.data() as Omit<Pair, 'id'>), id: s.id } as Pair) : null);
    });
  }, [pairId]);

  const partnerId = useMemo(() => pair?.members.find((m) => m !== uid) ?? null, [pair, uid]);

  // Профиль партнёра
  useEffect(() => {
    if (!partnerId) {
      setPartner(null);
      return;
    }
    return onSnapshot(doc(db, 'users', partnerId), (s) => {
      setPartner(s.exists() ? ({ ...(s.data() as Omit<UserProfile, 'uid'>), uid: s.id } as UserProfile) : null);
    });
  }, [partnerId]);

  // lastSeen: раз в минуту, пока приложение открыто
  useEffect(() => {
    if (!uid || !profile) return;
    const beat = () => {
      if (document.visibilityState === 'visible') {
        updateDoc(doc(db, 'users', uid), { lastSeen: serverTimestamp() }).catch(() => {});
      }
    };
    beat();
    const id = setInterval(beat, 60_000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', beat);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, !!profile]);

  const value: Ctx = { user, profile, pair, partner, partnerId, authReady, profileReady };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
