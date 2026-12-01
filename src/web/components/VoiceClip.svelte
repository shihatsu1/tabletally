<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import { voice, replayVoice } from '../lib/voice.svelte';
  import Icon from './Icon.svelte';
  /** `small`: on a seat chip in a hand the whole chip replays, with only a corner mark, so no text is covered. */
  let { playerId, name, small = false }: { playerId: string; name: string; small?: boolean } = $props();
</script>

{#if voice.latest[playerId]}
  <button type="button" class="clip" class:small class:speaking={voice.speaking === playerId}
    aria-label={t(voice.speaking === playerId ? 'voice.speaking' : 'voice.replay', { name })}
    onclick={() => replayVoice(playerId)}><span class="mark"><Icon name="mic" size={small ? 12 : 16} /></span></button>
{/if}

<style>
  .clip { position: absolute; right: 0; top: calc(100% - 4px); z-index: 5; min-width: 44px; min-height: 44px; padding: 0; display: grid; place-items: center; background: var(--felt-800); color: var(--cream); border: 1px solid var(--brass); border-radius: 50%; }
  .mark { display: grid; place-items: center; }
  .small { inset: 0; width: 100%; height: 100%; min-width: 0; min-height: 0; background: transparent; border-color: transparent; border-radius: 10px; }
  .small .mark { position: absolute; top: -6px; right: -4px; width: 20px; height: 20px; border-radius: 50%; background: var(--brass); color: #1d1608; }
  .speaking { animation: speaking .7s ease-in-out infinite alternate; }
  @keyframes speaking { to { box-shadow: 0 0 0 4px var(--brass); } }
  @media (prefers-reduced-motion: reduce) { .speaking { animation: none; box-shadow: 0 0 0 2px var(--brass); } }
</style>
