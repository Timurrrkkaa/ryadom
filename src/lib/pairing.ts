import { arrayUnion, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

// Без похожих символов (0/O, 1/I)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInviteCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}?join=${code}`;
}

export async function createRoom(uid: string): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    const codeRef = doc(db, 'inviteCodes', code);
    if ((await getDoc(codeRef)).exists()) continue;

    const pairRef = doc(collection(db, 'pairs'));
    await setDoc(pairRef, {
      inviteCode: code,
      members: [uid],
      meetingTitle: null,
      meetingDate: null,
      meetingStartDate: null,
      pulseCountToday: 0,
      pulseDateKey: null,
      livePulse: null,
      createdAt: serverTimestamp(),
    });
    try {
      // create-only правило: если код успели занять, получим permission-denied и попробуем другой
      await setDoc(codeRef, { pairId: pairRef.id, createdBy: uid });
    } catch {
      continue;
    }
    await updateDoc(doc(db, 'users', uid), { pairId: pairRef.id });
    return;
  }
  throw new Error('Не удалось создать комнату, попробуй ещё раз');
}

export async function joinRoom(uid: string, rawCode: string): Promise<void> {
  const code = rawCode.trim().toUpperCase();
  if (code.length !== 6) throw new Error('Код состоит из 6 символов');

  const codeSnap = await getDoc(doc(db, 'inviteCodes', code));
  if (!codeSnap.exists()) throw new Error('Комната с таким кодом не найдена');
  const pairId = codeSnap.data().pairId as string;

  const pairRef = doc(db, 'pairs', pairId);
  const pairSnap = await getDoc(pairRef);
  if (!pairSnap.exists()) throw new Error('Комната с таким кодом не найдена');
  const members = pairSnap.data().members as string[];

  if (!members.includes(uid)) {
    if (members.length >= 2) throw new Error('В этой комнате уже двое');
    await updateDoc(pairRef, { members: arrayUnion(uid) });
  }
  await updateDoc(doc(db, 'users', uid), { pairId });
}
