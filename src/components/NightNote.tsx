import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Button, Card } from './ui';

const KEY = 'seenNightNote';
const read = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/** Утренняя записка: то, что партнёр написал перед сном. Показывается один раз. */
export default function NightNote() {
  const { partner } = useApp();
  const [seen, setSeen] = useState(read);
  const at = partner?.sleepAt?.toMillis?.();
  if (!partner?.sleepNote || !at || Date.now() - at > 24 * 3600_000 || seen === String(at)) return null;

  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="text-sm opacity-60">🌙 {partner.name} оставил(а) на ночь</div>
      <p className="whitespace-pre-wrap break-words text-lg leading-snug">{partner.sleepNote}</p>
      <Button
        variant="soft"
        onClick={() => {
          try {
            localStorage.setItem(KEY, String(at));
          } catch {
            /* ignore */
          }
          setSeen(String(at));
        }}
      >
        Прочитано
      </Button>
    </Card>
  );
}
