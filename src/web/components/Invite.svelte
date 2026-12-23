<script lang="ts">
  import { t } from '../lib/i18n.svelte';

  /** The host's invite, in the middle of the table: a QR code, the room code and a copy button. */
  let { code }: { code: string } = $props();

  const link = $derived(`${location.origin}/#/r/${code}`);
  let svg = $state('');
  let copied = $state(false);

  $effect(() => {
    let live = true;
    // The QR library is only needed by the host's invite, so it loads on demand.
    import('qrcode')
      .then((QRCode) => QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b3b2e', light: '#f3e9d2' } }))
      .then((s) => live && (svg = s))
      .catch((e) => {
        if (import.meta.env.DEV) console.warn('QR failed', e);
        if (live) svg = '';
      });
    return () => (live = false);
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch (e) {
      // clipboard blocked: the code is on screen anyway
      if (import.meta.env.DEV) console.warn('copy failed', e);
    }
  }
</script>

<!-- the QR is a picture of the link below; the svg comes from the qrcode library, never from user text -->
<div class="qr" role="img" aria-label={t('room.qrAlt', { code })}>{@html svg}</div>
<p class="code" aria-label={`${t('room.codeLabel')}: ${code.split('').join(' ')}`}>{code}</p>
<button type="button" class="ghost" onclick={copy}>{copied ? t('room.copied') : t('room.copyLink')}</button>

<style>
  /* sized by the centre of the table: as big as the space left above the code and the button allows */
  .qr { flex: none; width: clamp(96px, min(80cqw, 100cqh - 92px), 340px); aspect-ratio: 1; border-radius: 12px; overflow: hidden; background: #f3e9d2; }
  .qr :global(svg) { display: block; width: 100%; height: auto; }
  .code { margin: 0; font-family: var(--font-display); font-variation-settings: 'SOFT' 100; font-weight: 800; font-variant-numeric: lining-nums; font-size: var(--step-2); line-height: 1; letter-spacing: .14em; color: var(--accent); text-shadow: var(--sign-shadow); }
  button { flex: none; min-height: 44px; border-color: var(--brass); }
</style>
