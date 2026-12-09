import type { Timestamp } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  name: string;
  avatarUrl: string;
  city: string;
  lat: number;
  lon: number;
  timezone: string;
  statusEmoji: string;
  statusText: string;
  lastSeen?: Timestamp | null;
  pairId: string | null;
  /** JSON push-подписки этого устройства (читает Worker, чтобы прислать уведомление) */
  pushSub?: string;
  /** Заряд энергии 10–100 */
  energy?: number;
  /** 'study' | 'travel' | 'free' | 'dnd' | '' */
  mode?: string;
  sleeping?: boolean;
  sleepNote?: string;
  sleepAt?: Timestamp | null;
}

export interface LivePulse {
  activeBy: string;
  updatedAt: Timestamp | null;
  x: number;
  y: number;
}

export interface Pair {
  id: string;
  inviteCode: string;
  members: string[];
  meetingTitle: string | null;
  meetingDate: Timestamp | null;
  meetingStartDate: Timestamp | null;
  pulseCountToday: number;
  /** Ключ дня (UTC), за который посчитан pulseCountToday — для сброса счётчика. */
  pulseDateKey?: string | null;
  livePulse: LivePulse | null;
  /** Общий росток: сколько дней оба заходили, последний засчитанный день, последний визит каждого */
  gardenGrowth?: number;
  gardenCounted?: string | null;
  activity?: Record<string, string>;
  createdAt: Timestamp | null;
}

export interface CanvasItem {
  id: string;
  authorId: string;
  type: 'sketch' | 'note' | 'song';
  content: string;
  meta: Record<string, string>;
  createdAt: Timestamp | null;
}

export interface DailyAnswer {
  id: string;
  dateKey: string;
  questionId: string;
  userId: string;
  answerText: string;
  createdAt: Timestamp | null;
}

export interface Moment {
  id: string;
  authorId: string;
  type: 'photo' | 'voice';
  mediaUrl: string;
  caption: string | null;
  locationCity: string;
  durationSec?: number;
  /** dateKey, если это «кадр дня» для сплит-открытки (в общем архиве не показывается) */
  split?: string;
  temp?: number | null;
  createdAt: Timestamp | null;
}

export interface Question {
  id: string;
  text: string;
  category: 'deep' | 'fun' | 'memories' | 'future';
}
