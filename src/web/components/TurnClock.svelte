<script lang="ts">
  import { session } from '../lib/session.svelte';
  import { t } from '../lib/i18n.svelte';
  import TurnRing from './TurnRing.svelte';

  /** The countdown for whoever is up, shown next to the status pill: your own seat is not always on screen. */
  const live = $derived(session.play?.toAct != null && session.play?.turnEndsAt != null);
</script>

{#if live}<span class="clock" title={t('play.turnTime')}><TurnRing big /></span>{/if}

<style>
  .clock { position: relative; flex: none; width: 44px; height: 44px; border-radius: 50%; background: var(--felt-900); }
</style>
