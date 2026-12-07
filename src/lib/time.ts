export type Phase = 'morning' | 'day' | 'sunset' | 'night';

export const browserTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function hourIn(tz: string, d = new Date()): number {
  const h = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(d);
  return Number(h) % 24;
}

export function phaseFor(hour: number): Phase {
  if (hour >= 5 && hour < 10) return 'morning';
  if (hour >= 10 && hour < 17) return 'day';
  if (hour >= 17 && hour < 21) return 'sunset';
  return 'night';
}

export function formatClock(tz: string, d = new Date()): string {
  return new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d);
}

/** Смещение часового пояса от UTC в минутах на момент d. */
export function tzOffsetMinutes(tz: string, d = new Date()): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(d)) p[part.type] = part.value;
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUTC - Math.floor(d.getTime() / 1000) * 1000) / 60000);
}

export function diffLabel(myTz: string, partnerTz: string, d = new Date()): string {
  const diff = tzOffsetMinutes(partnerTz, d) - tzOffsetMinutes(myTz, d);
  if (diff === 0) return 'то же время, что у тебя';
  const abs = Math.abs(diff);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const span = m ? `${h} ч ${m} мин` : `${h} ч`;
  return diff > 0 ? `на ${span} впереди тебя` : `на ${span} позади тебя`;
}

/** Ключ дня YYYY-MM-DD в UTC — единый для обоих партнёров, где бы они ни жили. */
export const dateKeyUTC = (d = new Date()) => d.toISOString().slice(0, 10);

export function agoLabel(ms: number): string {
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.floor(h / 24)} д назад`;
}

export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
