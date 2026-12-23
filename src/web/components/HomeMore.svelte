<script lang="ts">
  import { onMount } from 'svelte';
  import type { BotLevel } from '../../core/play';
  import type { GameUi } from '../games';
  import { t } from '../lib/i18n.svelte';

  let { roomName = $bindable(), unit = $bindable(), botLevels = $bindable(), setup = $bindable(),
    playerCount, counts, pickCount, ui, onclose }: {
    roomName: string; unit: string; botLevels: BotLevel[]; setup: unknown; playerCount: number;
    counts: readonly number[]; pickCount: (count: number) => void;
    ui: GameUi | undefined; onclose: () => void;
  } = $props();

  const levels: BotLevel[] = ['easy', 'normal', 'hard'];
  const setBotCount = (n: number) => { botLevels = Array.from({ length: n }, (_, i) => botLevels[i] ?? 'normal'); };
  // An in-stage overlay, not <dialog>.showModal(): the browser's top layer ignores the stage's 90 degree
  // rotation, so on an upright phone a native modal would be drawn sideways.
  let sheet: HTMLElement;
  let done: HTMLButtonElement;
  onMount(() => {
    const opener = document.activeElement;
    done.focus();
    return () => { if (opener instanceof HTMLElement) opener.focus(); };
  });
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onclose(); return; }
    if (e.key !== 'Tab') return;
    const items = [...sheet.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], summary')].filter((el) => !el.hasAttribute('disabled') && el.offsetParent !== null);
    const first = items[0], last = items[items.length - 1];
    if (!first || !last) return;
    const at = document.activeElement;
    if (e.shiftKey && (at === first || !sheet.contains(at))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (at === last || !sheet.contains(at))) { e.preventDefault(); first.focus(); }
  }
</script>

<svelte:window onkeydown={key} />
<div class="scrim" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) onclose(); }}>
<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="more-title" bind:this={sheet}>
  <form onsubmit={(event) => { event.preventDefault(); onclose(); }}>
    <div class="row head">
      <h2 id="more-title" class="grow">{t('home.moreTitle')}</h2>
      <button type="submit" class="primary" bind:this={done}>{t('home.done')}</button>
    </div>
    <div class="cols">
      <div>
        <fieldset class="lvl">
          <legend>{t('home.players')}</legend>
          <div class="level-choices">{#each counts as c (c)}<button type="button" class="ghost" aria-pressed={playerCount === c} onclick={() => pickCount(c)}>{c}</button>{/each}</div>
        </fieldset>
        <fieldset class="lvl">
          <legend>{t('home.computers')}</legend>
          <div class="level-choices">
            {#each Array.from({ length: playerCount }, (_, i) => i) as n (n)}<button type="button" class="ghost" aria-label={`${t('home.bots')}: ${n}`} aria-pressed={botLevels.length === n} onclick={() => setBotCount(n)}>{n}</button>{/each}
            <button type="button" class="ghost" aria-label={t('home.bots.solo')} onclick={() => setBotCount(playerCount - 1)}>{t('home.solo')}</button>
          </div>
        </fieldset>
        <label for="room-name">{t('home.roomName')}</label>
        <input id="room-name" bind:value={roomName} maxlength="40" required />
        <label for="unit">{t('home.unit')}</label>
        <input id="unit" bind:value={unit} maxlength="12" required />
        {#each botLevels as level, i (i)}
          <fieldset class="lvl">
            <legend>{t('home.bots.level', { n: i + 1 })}</legend>
            <div class="level-choices">{#each levels as l (l)}<button type="button" class="ghost" aria-pressed={level === l} onclick={() => (botLevels[i] = l)}>{t(`level.${l}`)}</button>{/each}</div>
          </fieldset>
        {/each}
      </div>
      <div>
        {#if ui && setup}<h3 class="opt-title">{t('home.options')}</h3><ui.Setup {setup} {playerCount} onchange={(next: unknown) => (setup = next)} />{/if}
      </div>
    </div>
  </form>
</div>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: max(8px, var(--safe-top, 0px)) 12px; background: color-mix(in srgb, var(--felt-950) 80%, transparent); }
  .sheet { width: min(860px, 100%); max-height: 100%; overflow: auto; overscroll-behavior: contain; color: var(--text); background: var(--bg-raised); border: 1px solid var(--brass); border-radius: var(--radius); padding: 12px 16px 16px; }
  .head { position: sticky; top: -12px; background: var(--bg-raised); padding: 12px 0 6px; margin-top: -12px; z-index: 1; }
  .head h2 { margin: 0; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .cols > div { min-width: 0; }
  .cols :global(.row) { min-height: 44px; height: auto; flex-wrap: wrap; }
  .cols :global(fieldset) { min-width: 0; }
  .lvl { min-width: 0; border: 0; padding: 0; margin: 12px 0 0; }
  .lvl legend { color: var(--text-dim); margin-bottom: 4px; }
  .level-choices { display: flex; flex-wrap: wrap; gap: 6px; }
  .level-choices button { min-width: 44px; min-height: 44px; }
  .opt-title { font-size: var(--step--1); margin: 14px 0 4px; font-family: var(--font-ui); color: var(--text-dim); }
  @container stage (width >= 900px) { .cols { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } }
</style>
