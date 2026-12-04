<script lang="ts">
  import { t } from '../lib/i18n.svelte';

  let { code }: { code: string } = $props();

  const link = $derived(`${location.origin}/#/r/${code}`);
  let svg = $state('');
  let copied = $state(false);

  $effect(() => {
    let live = true;
    // The QR library is only needed by the host's invite card, so it loads on demand.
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

<section class="card invite">

  <!-- the QR is a picture of the link below; the svg comes from the qrcode library, never from user text -->
  <div class="qr" role="img" aria-label={t('room.qrAlt', { code })}>{@html svg}</div>
  <div class="invite-details"><h2>{t('room.share')}</h2>
  <p class="code" aria-label={t('room.codeLabel')}>{code}</p>
  <button type="button" onclick={copy}>{copied ? t('room.copied') : t('room.copyLink')}</button></div>
</section>

<style>
  .invite { display: grid; grid-template-columns: 120px minmax(0, 1fr); align-items: center; gap: 6px; padding: 6px; margin: 0; }
  .invite-details { min-width: 0; }
  .invite button { min-height: 44px; }
  .invite h2 { font-size: .8rem; margin: 0; }
  .qr { width: 100%; aspect-ratio: 1; margin: 0; border-radius: 12px; overflow: hidden; background: #f3e9d2; }
  .qr :global(svg) { display: block; width: 100%; height: auto; }
  .code { font-family: var(--font-display); font-variation-settings: 'SOFT' 100; font-weight: 800; font-variant-numeric: lining-nums; font-size: var(--step-1); letter-spacing: .14em; margin: .15em 0; color: var(--accent); text-shadow: 3px 3px 0 var(--felt-950); }
  @container stage (height < 460px) { .invite { grid-template-columns: 88px minmax(0, 1fr); } }
</style>
