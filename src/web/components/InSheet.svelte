<script lang="ts">
  import { setContext, type Snippet } from 'svelte';
  import type { PlayEnvelope } from '../../shared/protocol';
  import type { PdView } from '../../games/pusoy-dos/engine';
  /** Marks everything inside as drawn in an overlay (the Last hand view), so its table does not take over the header banner. */
  let { children, play, pdLead }: { children: Snippet; play: PlayEnvelope; pdLead?: PdView['lead'] } = $props();
  setContext('tt-in-sheet', { get play() { return play; }, get pdLead() { return pdLead; } });
</script>
{@render children()}
