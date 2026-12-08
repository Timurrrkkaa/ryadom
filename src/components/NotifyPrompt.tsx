import { useState } from 'react';
import { Bell } from 'lucide-react';
import { notifyPermission, requestNotify } from '../lib/notify';
import { Button, Card } from './ui';

export default function NotifyPrompt({ compact = false }: { compact?: boolean }) {
  const [perm, setPerm] = useState(notifyPermission());

  async function enable() {
    setPerm(await requestNotify());
  }

  if (perm === 'default') {
    const btn = (
      <Button onClick={enable} variant={compact ? 'soft' : 'primary'}>
        <Bell className="h-4 w-4" /> Включить уведомления
      </Button>
    );
    return compact ? (
      btn
    ) : (
      <Card className="flex flex-col gap-3 p-4">
        <p className="text-sm">Узнавай сразу, когда партнёр касается сердца, присылает фото, скетч или отвечает на вопрос.</p>
        {btn}
      </Card>
    );
  }

  if (!compact) return null;
  const text =
    perm === 'granted'
      ? 'Уведомления включены ✓ Они приходят, пока приложение открыто или только что свёрнуто.'
      : perm === 'denied'
        ? 'Уведомления заблокированы — разреши их в настройках телефона или браузера.'
        : 'Уведомления на iPhone: сначала добавь приложение на экран «Домой», потом открой его оттуда и включи здесь.';
  return <p className="text-sm opacity-70">{text}</p>;
}
