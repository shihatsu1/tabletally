let users = 0;
let sentinel: WakeLockSentinel | null = null;
let updating = false;
let queued = false;

async function update(): Promise<void> {
  queued = true;
  if (updating) return;
  updating = true;
  try {
    while (queued) {
      queued = false;
      const wanted = () => users > 0 && document.visibilityState === 'visible';
      if (wanted() && (!sentinel || sentinel.released)) {
        try {
          sentinel = await navigator.wakeLock.request('screen');
        } catch {
          // Wake lock is optional and the browser may refuse it.
        }
      }
      if (!wanted() && sentinel) {
        const held = sentinel;
        sentinel = null;
        await held.release().catch(() => undefined);
      }
    }
  } finally {
    updating = false;
  }
}

/** Hold the screen awake until this room's running hand or its screen goes away. */
export function keepScreenAwake(): () => void {
  if (typeof navigator === 'undefined' || !navigator.wakeLock) return () => undefined;
  if (++users === 1) document.addEventListener('visibilitychange', update);
  void update();
  return () => {
    if (--users === 0) document.removeEventListener('visibilitychange', update);
    void update();
  };
}
