import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`glass rounded-[1.75rem] ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  variant = 'primary',
  loading,
  className = '',
  children,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost'; loading?: boolean }) {
  const v = {
    primary:
      'bg-gradient-to-b from-stone-700 to-stone-900 text-white shadow-[0_8px_20px_-8px_rgba(30,20,50,.55)] dark:from-white dark:to-stone-200 dark:text-stone-900',
    soft: 'bg-black/[.06] ring-1 ring-inset ring-black/[.04] dark:bg-white/10 dark:ring-white/10',
    ghost: 'bg-transparent',
  }[variant];
  return (
    <button
      {...p}
      disabled={p.disabled || loading}
      className={`flex select-none items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-[15px] font-semibold transition active:scale-[.97] disabled:opacity-50 ${v} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export const inputCls =
  'w-full rounded-2xl bg-black/[.05] px-4 py-3.5 text-base outline-none ring-1 ring-inset ring-black/[.05] placeholder:text-stone-400 focus:bg-white/60 focus:ring-2 focus:ring-rose-300/60 dark:bg-white/10 dark:ring-white/10 dark:focus:bg-white/15';

export function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${inputCls} ${p.className ?? ''}`} />;
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{children}</p>;
}

export function Spinner() {
  return <Loader2 className="h-6 w-6 animate-spin text-stone-400" />;
}

export function Splash() {
  return (
    <div className="flex h-full items-center justify-center bg-[#fbf8f4]">
      <Spinner />
    </div>
  );
}

/** Экран до входа в основное приложение: тёплый статичный фон. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <div
      className="min-h-full overflow-y-auto px-6 pt-safe pb-safe text-stone-800"
      style={{ background: 'linear-gradient(160deg,#ffe3cf 0%,#fbf0e6 45%,#e9e0fa 100%)' }}
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 py-10">{children}</div>
    </div>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            className="pb-sheet relative mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-[#fbf8f4] p-5 text-stone-800 shadow-soft dark:bg-[#1b1f33] dark:text-stone-100"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 340 }}
          >
            <div className="mx-auto -mt-2 mb-3 h-1 w-10 rounded-full bg-black/15 dark:bg-white/20" />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold">{title}</h2>
              <button onClick={onClose} className="rounded-full bg-black/5 p-2 dark:bg-white/10" aria-label="Закрыть">
                <X className="h-4 w-4" />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Avatar({ url, name, size = 40 }: { url?: string; name?: string; size?: number }) {
  return url ? (
    <img src={url} alt="" draggable={false} className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <div
      className="flex items-center justify-center rounded-full bg-gradient-to-br from-orange-200 to-violet-300 font-semibold text-white"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {(name || '?').slice(0, 1).toUpperCase()}
    </div>
  );
}
