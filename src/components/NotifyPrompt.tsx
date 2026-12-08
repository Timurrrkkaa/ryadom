import { useState } from 'react';
import { Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { notifyPermission, requestNotify } from '../lib/notify';
import { diagnosePush, pushConfigured, syncPush } from '../lib/push';
import { Button, Card } from './ui';

export default function NotifyPrompt({ compact = false }: { compact?: boolean }) {
  const { user, profile } = useApp();
  const [perm, setPerm] = useState(notifyPermission());
  const [report, setReport] = useState<string[] | null>(null);
  const [checking, setChecking] = useState(false);

  async function enable() {
    const p = await requestNotify();
    setPerm(p);
    if (p === 'granted' && user) await syncPush(user.uid, profile?.pushSub).catch(() => {});
  }

  async function check() {
    if (!user) return;
    setChecking(true);
    setReport(await diagnosePush(user.uid));
    setChecking(false);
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
      ? pushConfigured
        ? 'Уведомления включены ✓ Они приходят и когда приложение закрыто.'
        : 'Уведомления включены ✓ Они приходят, пока приложение открыто или только что свёрнуто.'
      : perm === 'denied'
        ? 'Уведомления заблокированы — разреши их в настройках телефона или браузера.'
        : 'Уведомления на iPhone: сначала добавь приложение на экран «Домой», потом открой его оттуда и включи здесь.';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm opacity-70">{text}</p>
      {perm === 'granted' && (
        <Button variant="soft" loading={checking} onClick={check}>
          <Bell className="h-4 w-4" /> Проверить уведомления
        </Button>
      )}
      {report && (
        <ul className="flex flex-col gap-1 rounded-2xl bg-black/5 p-3 text-xs dark:bg-white/10">
          {report.map((l, i) => (
            <li key={i} className="break-words">
              {l}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
