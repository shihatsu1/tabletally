<script lang="ts">
  import { onMount, tick, type Snippet } from 'svelte';
  import { t } from '../lib/i18n.svelte';

  /**
   * The one overlay: focus moves in, Tab stays inside, Esc and the Close button close it, focus goes back to the opener.
   * It sits inside the stage (never in the browser's top layer, which ignores the stage rotation).
   */
  let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet } = $props();
  let box: HTMLDivElement | undefined = $state();
  let opener: Element | null = null;

  onMount(() => {
    opener = document.activeElement;
    const focusInside = (e: FocusEvent) => {
      if (box && e.target instanceof Node && !box.contains(e.target)) focusable()[0]?.focus();
    };
    window.addEventListener('focusin', focusInside);
    void tick().then(() => focusable()[0]?.focus());
    return () => { window.removeEventListener('focusin', focusInside); if (opener instanceof HTMLElement) opener.focus(); };
  });

  function focusable() {
    return [...(box?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])') ?? [])].filter(el => el.offsetParent !== null);
  }

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Escape') { e.stopPropagation(); onclose(); return; }
    if (e.key !== 'Tab' || !box) return;
    const items = focusable();
    if (items.length === 0) return;
    const first = items[0]!, last = items[items.length - 1]!;
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
</script>

<svelte:window onkeydown={keydown} />
<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="sheet" role="dialog" aria-modal="true" aria-label={title} bind:this={box}>
  <div class="head"><strong>{title}</strong><button type="button" class="ghost" onclick={onclose}>{t('room.closeMenu')}</button></div>
  <div class="body">{@render children()}</div>
</div>

<style>
  .scrim { position: fixed; inset: 0; z-index: 50; background: #0008; }
  .sheet { position: fixed; z-index: 51; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(520px, calc(100% - 24px)); max-height: calc(100% - 24px); display: flex; flex-direction: column; gap: 8px; padding: 10px 12px 12px; border-radius: 16px; border: 1px solid var(--line); background: var(--bg, #0b2f25); box-shadow: 0 12px 30px #000a; color: var(--text); }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-family: var(--font-display); font-size: var(--step-0); }
  .head { flex: none; min-width: 0; }
  .head strong { overflow-wrap: anywhere; }
  .head button { min-height: 44px; flex: none; }
  .body { min-height: 0; overflow-y: auto; display: grid; gap: 10px; }
</style>
