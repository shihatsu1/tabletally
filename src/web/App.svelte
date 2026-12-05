<script lang="ts">
  import { onMount } from 'svelte';
  import { attachOrientation, orientation } from './lib/orientation.svelte';
  import ActionAnimations from './components/ActionAnimations.svelte';
  import { attachVoiceAudio, voice, setVoice } from './lib/voice.svelte';
  import { ROOM_CODE_PATTERN } from '../shared/protocol';
  import Home from './components/Home.svelte';
  import Icon from './components/Icon.svelte';
  import Room from './components/Room.svelte';
  import { fx, setSound } from './lib/effects.svelte';
  import { setLang, setLargeText, t, ui } from './lib/i18n.svelte';

  let SceneRoute = $state<typeof import('./dev/SceneRoute.svelte').default | null>(null);
  if (import.meta.env.DEV) {
    void import('./dev/SceneRoute.svelte').then((module) => { SceneRoute = module.default; });
  }

  let voiceAudio: HTMLAudioElement;
  onMount(() => attachVoiceAudio(voiceAudio));
  onMount(attachOrientation);

  let hash = $state(location.hash);
  $effect(() => {
    const on = () => (hash = location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  });
  $effect(() => setLang(ui.lang));
  $effect(() => {
    void orientation.rotated;
    window.dispatchEvent(new Event('tt:animation-reset'));
  });

  const roomCode = $derived.by(() => {
    const m = /^#\/r\/([A-Za-z0-9]{1,12})$/.exec(hash);
    const code = m?.[1]?.toUpperCase() ?? null;
    return code && ROOM_CODE_PATTERN.test(code) ? code : null;
  });
</script>

<div class="stage" class:rotated={orientation.rotated} data-large={ui.largeText ? "true" : undefined}>
<audio bind:this={voiceAudio} preload="auto"></audio>
<main>
  <nav class="row">
    <a class="grow brand" href="#/">TableTally</a>
    <button type="button" class="ghost tog" aria-pressed={fx.sound} aria-label={`${t('nav.sound')}: ${t(fx.sound ? 'nav.on' : 'nav.off')}`} onclick={() => setSound(!fx.sound)}><Icon name={fx.sound ? 'sound' : 'sound-off'} /><span class="txt">{t('nav.sound')}: {t(fx.sound ? 'nav.on' : 'nav.off')}</span></button>
    <button type="button" class="ghost tog" aria-pressed={voice.on} aria-label={`${t('voice.setting')}: ${t(voice.on ? 'nav.on' : 'nav.off')}`} onclick={() => setVoice(!voice.on)}><Icon name="mic" /><span class="txt">{t('voice.setting')}: {t(voice.on ? 'nav.on' : 'nav.off')}</span></button>
    <button type="button" class="ghost tog" aria-pressed={ui.largeText} aria-label={`${t('nav.largeText')}: ${t(ui.largeText ? 'nav.on' : 'nav.off')}`} onclick={() => setLargeText(!ui.largeText)}><span aria-hidden="true">Aa</span><span class="txt">{t('nav.largeText')}: {t(ui.largeText ? 'nav.on' : 'nav.off')}</span></button>
  </nav>

  {#if import.meta.env.DEV && hash.startsWith('#/dev/scene')}
    {#if SceneRoute}{#key hash}<SceneRoute />{/key}{/if}
  {:else if roomCode}
    {#key roomCode}<Room code={roomCode} />{/key}
  {:else}
    <Home />
  {/if}

  <footer class="dim"><span class="full-disclaimer">{t('app.disclaimer')}</span><span class="short-disclaimer">{t('app.disclaimerShort')}</span></footer>
</main>
<ActionAnimations />
</div>

<style>
  .stage { position: fixed; inset: 0; width: 100dvw; height: 100dvh; container-type: size; container-name: stage; overflow: auto; overscroll-behavior: contain;
    --safe-top: env(safe-area-inset-top); --safe-right: env(safe-area-inset-right); --safe-bottom: env(safe-area-inset-bottom); --safe-left: env(safe-area-inset-left);
    padding: var(--safe-top) max(12px, var(--safe-right)) var(--safe-bottom) max(12px, var(--safe-left)); }
  .stage.rotated { inset: auto; top: 0; left: 0; width: 100dvh; height: 100dvw; transform-origin: top left; transform: translateX(100vw) rotate(90deg);
    --safe-top: env(safe-area-inset-right); --safe-right: env(safe-area-inset-bottom); --safe-bottom: env(safe-area-inset-left); --safe-left: env(safe-area-inset-top); }


  /* Home is a table in either system colour scheme. Keep its overlays in the stage. */
  .stage:has(:global(.home)) {
    --bg: var(--felt-800); --bg-raised: var(--felt-700); --bg-deep: var(--felt-900);
    --text: var(--cream); --text-dim: var(--cream-dim); --line: var(--brass);
    --accent: var(--brass-soft); --sign-shadow: 2px 2px 0 var(--felt-950);
    color-scheme: dark; color: var(--cream);
    border: 8px solid var(--brass-deep); border-radius: 22px / 20px;
    background: radial-gradient(ellipse at 50% 25%, color-mix(in srgb, var(--felt-600) 93%, transparent), color-mix(in srgb, var(--felt-800) 95%, transparent)), url('/art/felt.webp') center / 256px repeat;
    box-shadow: inset 0 0 0 2px var(--brass-soft);
  }
  .stage:has(:global(.home)) .tog { border: 1px solid var(--brass); border-radius: 24px; background: var(--felt-900); color: var(--cream); }
  .stage:has(:global(.home)) footer { color: var(--cream-dim); }
  /* the stage is its own query container, so it cannot be sized by a container query: a phone is a short or a narrow viewport (the stage is turned when upright) */
  @media (max-height: 520px), (max-width: 520px) { .stage:has(:global(.home)) { border-width: 4px; } }
  /* a tablet is much taller than the lobby: centre it on the table instead of leaving the lower half empty */
  @media (min-height: 700px) and (min-width: 700px) { .stage:has(:global(.home)) { display: flex; flex-direction: column; justify-content: center; } }
  main { max-width: 1180px; margin: 0 auto; padding: 10px 0 40px; }
  nav { margin-top: 6px; }
  nav a { font-family: var(--font-display); font-variation-settings: 'SOFT' 100; color: var(--accent); text-decoration: none; font-weight: 800; font-size: var(--step-1); text-shadow: var(--sign-shadow); }
  .brand { display: inline-flex; align-items: center; min-height: 44px; }
  nav { flex-wrap: wrap; }
  .tog { min-height: 44px; padding: .3em .8em; font-size: .85rem; }
  .tog { display: inline-flex; align-items: center; gap: 8px; }
  .tog[aria-pressed='false'] :global(svg) { opacity: .7; }
  footer { font-size: var(--step--2); margin: 28px auto 0; text-align: center; max-width: 42ch; line-height: 1.5; }
  .short-disclaimer { display: none; }
  .stage[data-large] { font-size: 150%; --zs: 1.5; }
  .stage[data-large] :global(:is(.name, .sub, .live small, .who, .mk, .cap, .pn, .nm, .kd, button)) { white-space: normal; text-overflow: clip; overflow: visible; overflow-wrap: break-word; }
  :global(html:has(.stage[data-large])) { font-size: 150%; }
  :global(html:has(.stage[data-large]) body) { font-size: .666667rem; }
  @container stage (aspect-ratio <= 1) { main { max-width: 520px; } }
  @container stage (width < 700px) { .tog { width: 44px; min-width: 44px; padding: 0; justify-content: center; } .tog .txt { display: none; } }
  /* Short stages (a phone held sideways): icon-only toggles, slimmer bar and footer. */
  @container stage (aspect-ratio > 1) {
    main:has(:global(.waiting)) { height: calc(100cqh - var(--safe-top) - var(--safe-bottom)); display: grid; grid-template-rows: auto minmax(0, 1fr) auto; min-height: 0; padding-bottom: 0; }
    main:has(:global(.waiting)) footer { margin: 0; position: relative; z-index: 1; }
  }
  @container stage (height < 520px) {
    main { padding: 2px 0; }
    nav { margin-top: 0; flex-wrap: nowrap; }

    .full-disclaimer { display: none; }
    .short-disclaimer { display: inline; }
    footer { margin: 4px auto 0; max-width: none; font-size: .7rem; line-height: 1.25; }
  }

</style>
