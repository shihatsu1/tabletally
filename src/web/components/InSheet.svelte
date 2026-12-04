<script lang="ts">
  import { setContext, type Snippet } from 'svelte';
  /** Marks everything inside as drawn in an overlay (the Last hand view), so its table does not take over the header banner. */
  let { children }: { children: Snippet } = $props();
  setContext('tt-in-sheet', true);
</script>
{@render children()}
