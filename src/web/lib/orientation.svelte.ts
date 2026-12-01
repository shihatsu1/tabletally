import { toStage } from './stage';
export { toStage };

export const orientation = $state({ rotated: false, width: 0, height: 0, viewportWidth: 0, scannerOpen: false });

/** Mounted once by App. The stage is the only consumer of viewport geometry. */
export function attachOrientation(): () => void {
  const coarse = matchMedia('(pointer: coarse)');
  const standalone = matchMedia('(display-mode: standalone)');
  function update() {
    const input = document.activeElement;
    const typing = input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement &&
      !['button', 'submit', 'reset', 'radio', 'checkbox', 'range', 'color', 'file', 'hidden'].includes(input.type) ||
      input instanceof HTMLElement && input.isContentEditable;
    orientation.viewportWidth = window.innerWidth;
    orientation.rotated = coarse.matches && window.innerHeight > window.innerWidth && !typing && !orientation.scannerOpen;
    orientation.width = orientation.rotated ? window.innerHeight : window.innerWidth;
    orientation.height = orientation.rotated ? window.innerWidth : window.innerHeight;
  }
  function lock() {
    const screenOrientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
    if (standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone) {
      try { void screenOrientation?.lock?.('landscape').catch(() => undefined); } catch { /* unsupported */ }
    }
  }
  update(); lock();
  const focus = () => queueMicrotask(update);
  window.addEventListener('resize', update);
  document.addEventListener('focusin', focus);
  document.addEventListener('focusout', focus);
  coarse.addEventListener('change', update);
  standalone.addEventListener('change', lock);
  // Scanner changes do not necessarily resize the window.
  window.addEventListener('tt:scanner', update);
  return () => {
    window.removeEventListener('resize', update);
    document.removeEventListener('focusin', focus);
    document.removeEventListener('focusout', focus);
    coarse.removeEventListener('change', update);
    standalone.removeEventListener('change', lock);
    window.removeEventListener('tt:scanner', update);
  };
}

export function setScannerOpen(open: boolean): void {
  orientation.scannerOpen = open;
  window.dispatchEvent(new Event('tt:scanner'));
}
