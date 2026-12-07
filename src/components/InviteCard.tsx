import { useState } from 'react';
import { Check, Copy, Share2 } from 'lucide-react';
import { inviteLink } from '../lib/pairing';

export default function InviteCard({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Скопируй ссылку', link);
    }
  }

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Рядом', text: `Заходи в нашу комнату. Код: ${code}`, url: link });
        return;
      } catch {
        /* отмена */
      }
    }
    copy();
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="font-mono text-4xl font-semibold tracking-[.35em]">{code}</div>
      <div className="flex gap-2">
        <button onClick={copy} className="flex items-center gap-2 rounded-2xl bg-black/5 px-4 py-3 text-sm dark:bg-white/10">
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Ссылка
        </button>
        <button onClick={share} className="flex items-center gap-2 rounded-2xl bg-stone-900 px-4 py-3 text-sm text-white dark:bg-white dark:text-stone-900">
          <Share2 className="h-4 w-4" /> Отправить
        </button>
      </div>
    </div>
  );
}
