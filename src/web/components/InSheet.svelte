<script lang="ts">
  import { setContext, type Snippet } from 'svelte';
  import type { PlayEnvelope } from '../../shared/protocol';
  /** Marks everything inside as drawn in an overlay (the Last hand view), so its table does not take over the header banner. */
  let { children, play }: { children: Snippet; play: PlayEnvelope } = $props();
  setContext('tt-in-sheet', { get play() { return play; } });
</script>
{@render children()}
