export type VideoKind = 'yt' | 'vimeo' | 'file';
export interface VideoSrc {
  kind: VideoKind;
  /** id для YouTube/Vimeo, полный адрес для файла */
  vid: string;
  url: string;
}

export function parseVideo(input: string): VideoSrc | null {
  const raw = input.trim();
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return id ? { kind: 'yt', vid: id, url: raw } : null;
  }
  if (host === 'youtube.com' || host === 'music.youtube.com') {
    const v = u.searchParams.get('v');
    if (v) return { kind: 'yt', vid: v, url: raw };
    const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/);
    if (m) return { kind: 'yt', vid: m[1], url: raw };
    return null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/(\d{5,})/);
    return m ? { kind: 'vimeo', vid: m[1], url: raw } : null;
  }
  if (/\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(u.pathname + u.search) && u.protocol === 'https:') {
    return { kind: 'file', vid: raw, url: raw };
  }
  return null;
}

export type PlayState = 'playing' | 'paused';

export interface Adapter {
  play(): void;
  pause(): void;
  seek(t: number): void;
  time(): Promise<number>;
  destroy(): void;
}
type Emit = (e: 'playing' | 'paused' | 'seek') => void;

let ytPromise: Promise<any> | null = null;
function loadYT(): Promise<any> {
  const w = window as any;
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (!ytPromise) {
    ytPromise = new Promise((res) => {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prev?.();
        res(w.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return ytPromise;
}

export async function createAdapter(host: HTMLElement, src: VideoSrc, emit: Emit): Promise<Adapter> {
  const el = document.createElement('div');
  host.appendChild(el);

  if (src.kind === 'file') {
    const v = document.createElement('video');
    v.controls = true;
    v.playsInline = true;
    v.preload = 'metadata';
    v.src = src.vid;
    v.style.background = '#000';
    el.replaceWith(v);
    v.addEventListener('play', () => emit('playing'));
    v.addEventListener('pause', () => emit('paused'));
    v.addEventListener('seeked', () => emit('seek'));
    return {
      play: () => void v.play().catch(() => {}),
      pause: () => v.pause(),
      seek: (t) => {
        v.currentTime = t;
      },
      time: async () => v.currentTime,
      destroy: () => {
        v.pause();
        v.removeAttribute('src');
        v.load();
        v.remove();
      },
    };
  }

  if (src.kind === 'vimeo') {
    const { default: Player } = await import('@vimeo/player');
    const p = new Player(el, { url: `https://vimeo.com/${src.vid}`, playsinline: true });
    p.on('play', () => emit('playing'));
    p.on('pause', () => emit('paused'));
    p.on('seeked', () => emit('seek'));
    await p.ready();
    return {
      play: () => void p.play().catch(() => {}),
      pause: () => void p.pause().catch(() => {}),
      seek: (t) => void p.setCurrentTime(t).catch(() => {}),
      time: () => p.getCurrentTime(),
      destroy: () => {
        void p.destroy();
      },
    };
  }

  // YouTube
  const YT = await loadYT();
  let last = 0;
  let playing = false;
  let tick = 0;
  const player: any = await new Promise((res) => {
    const pl = new YT.Player(el, {
      videoId: src.vid,
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: () => res(pl),
        onStateChange: (e: { data: number }) => {
          if (e.data === 1) {
            playing = true;
            emit('playing');
          } else if (e.data === 2) {
            playing = false;
            emit('paused');
          }
        },
      },
    });
  });
  // У YouTube нет события «перемотка» — ловим скачок времени
  tick = window.setInterval(() => {
    try {
      const t: number = player.getCurrentTime();
      const expected = playing ? last + 0.7 : last;
      if (Math.abs(t - expected) > 1.5) emit('seek');
      last = t;
    } catch {
      /* ignore */
    }
  }, 700);
  return {
    play: () => player.playVideo(),
    pause: () => player.pauseVideo(),
    seek: (t) => {
      last = t;
      player.seekTo(t, true);
    },
    time: async () => player.getCurrentTime(),
    destroy: () => {
      window.clearInterval(tick);
      try {
        player.destroy();
      } catch {
        /* ignore */
      }
    },
  };
}
