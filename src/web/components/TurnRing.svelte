<script lang="ts">
  import { untrack } from 'svelte';
  import { session } from '../lib/session.svelte';
  import { t } from '../lib/i18n.svelte';

  let { label = '', big = false, inside = false }: { label?: string; big?: boolean; inside?: boolean } = $props();
  let now = $state(Date.now());
  let duration = $state(1);
  const deadline = $derived(session.play?.turnEndsAt ?? null);
  $effect(() => {
    if (deadline === null) return;
    now = Date.now();
    duration = Math.max(1, deadline - (now + untrack(() => session.clockOffset)));
    const timer = setInterval(() => (now = Date.now()), 100);
    return () => clearInterval(timer);
  });
  const remaining = $derived(deadline === null ? null : Math.max(0, deadline - (now + session.clockOffset)));
  const fraction = $derived(remaining === null ? 1 : Math.min(1, remaining / duration));
  const colour = $derived(fraction > .5 ? 'var(--mint)' : fraction > .25 ? 'var(--brass-soft)' : fraction > .1 ? '#ffae68' : '#ff967a');
</script>

<div class="turn-ring" class:big class:inside style="--ring-colour: {colour}">
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <circle class="track" cx="32" cy="32" r="29" />
    <circle class="drain" cx="32" cy="32" r="29" pathLength="100" stroke-dasharray="100" stroke-dashoffset={100 * (1 - fraction)} />
  </svg>
  {#if remaining !== null && (big || inside || remaining <= 10_000)}<span class="secs" aria-hidden="true">{Math.ceil(remaining / 1000)}</span>{:else if remaining === null && label}<span class="doing">{label}</span>{/if}
  {#if remaining !== null}<span class="sr-only" role="timer">{t('play.timeLeft', { t: `${Math.ceil(remaining / 1000)}s` })}</span>{/if}
  {#key deadline}{#if deadline !== null}<span class="spark a" aria-hidden="true">✦</span><span class="spark b" aria-hidden="true">✦</span>{/if}{/key}
</div>

<style>
  .turn-ring { position: absolute; inset: -4px; color: var(--ring-colour); }
  .turn-ring.big { inset: 0; }
  /* inside an avatar circle: the ring sits on the avatar's border and the seconds replace the initial */
  .turn-ring.inside { inset: 0; }
  .inside .secs { background: rgba(6, 36, 28, .94); min-width: 22px; padding: 2px; font-size: .95rem; line-height: 1; color: var(--cream, #f3e9d2); }
  .inside svg { stroke-width: 5; }
  .inside .track { opacity: .35; }
  .secs { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); min-width: 22px; padding: 0 3px; border-radius: 999px; background: var(--felt-950); color: var(--cream); text-align: center; font: 800 .8rem/1.35 var(--font-ui); font-variant-numeric: tabular-nums; }
  .big .secs { background: none; font-size: 1.05rem; color: var(--ring-colour); }
  svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 3; transform: rotate(-90deg); }
  .track { opacity: .2; }
  .drain { stroke-linecap: round; transition: stroke-dashoffset 100ms linear; }
  .doing { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .spark { position: absolute; font-size: 14px; animation: sparkle .6s ease-out 2; }
  .a { right: -4px; top: 0; } .b { left: -4px; bottom: 0; animation-delay: .2s; }
  @keyframes sparkle { from { opacity: 0; transform: scale(.4); } 50% { opacity: 1; } to { opacity: 0; transform: scale(1.3); } }
  .spark { animation-fill-mode: both; }
  @media (prefers-reduced-motion: reduce) { .spark { display: none; animation: none; } .drain { transition: none; } }
</style>
