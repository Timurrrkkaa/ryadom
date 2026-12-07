const MAP: Record<string, string> = {
  'auth/invalid-credential': 'Неверная почта или пароль',
  'auth/wrong-password': 'Неверная почта или пароль',
  'auth/user-not-found': 'Неверная почта или пароль',
  'auth/email-already-in-use': 'Эта почта уже зарегистрирована — попробуй войти',
  'auth/weak-password': 'Пароль слишком простой (минимум 6 символов)',
  'auth/missing-email': 'Введи адрес почты',
  'auth/invalid-email': 'Проверь адрес почты',
  'auth/too-many-requests': 'Слишком много попыток, попробуй чуть позже',
  'auth/network-request-failed': 'Нет сети',
  'auth/invalid-action-code': 'Ссылка устарела — запроси новую',
  'permission-denied': 'Нет доступа (проверь правила Firestore/Storage)',
  unavailable: 'Нет связи с сервером',
};

export function errMsg(e: unknown): string {
  const code = (e as { code?: string })?.code;
  if (code && MAP[code]) return MAP[code];
  if (code?.startsWith('storage/')) return 'Ошибка хранилища: ' + code;
  return (e as Error)?.message || 'Что-то пошло не так';
}
