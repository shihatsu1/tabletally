<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  /**
   * The full-screen felt used before the first hand: a header, seats down both sides and a centre.
   * `seats` is how many places there are; place 0 (you, or the first free seat) sits bottom left.
   */
  let { title, sub, actions, seats, seat, centre, inert = false, label }: {
    title: string; sub: Snippet; actions: Snippet; seats: number; seat: Snippet<[number]>; centre: Snippet; inert?: boolean; label: string;
  } = $props();

  const half = $derived(Math.ceil(seats / 2));
  const left = $derived(Array.from({ length: half }, (_, i) => half - 1 - i));
  const right = $derived(Array.from({ length: seats - half }, (_, i) => half + i));

  // The page's own nav and footer are behind this screen: keep them out of the tab order.
  onMount(() => {
    const behind = [...document.querySelectorAll('main > nav, main > footer')];
    behind.forEach((el) => el.setAttribute('inert', ''));
    return () => behind.forEach((el) => el.removeAttribute('inert'));
  });
</script>

<div class="room" {inert}>
  <header>
    <div class="who"><h1>{title}</h1><p>{@render sub()}</p></div>
    <div class="actions">{@render actions()}</div>
  </header>
  <section class="felt waiting-table" aria-label={label}>
    <div class="seats side left">{#each left as i (i)}<div class="place">{@render seat(i)}</div>{/each}</div>
    <div class="mid">{@render centre()}</div>
    <div class="seats side right">{#each right as i (i)}<div class="place">{@render seat(i)}</div>{/each}</div>
  </section>
</div>

<style>
  .room { position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; gap: 4px; overflow: hidden; color: var(--cream);
    padding: calc(var(--safe-top) + 2px) max(8px, var(--safe-right)) calc(var(--safe-bottom) + 8px) max(8px, var(--safe-left));
    background: radial-gradient(ellipse at 50% 20%, color-mix(in srgb, var(--felt-600) 93%, transparent), color-mix(in srgb, var(--felt-800) 96%, transparent)), url('/art/felt.webp') center / 256px repeat; }
  header { flex: none; display: flex; align-items: center; gap: 8px; min-height: 48px; }
  .who { flex: 1; min-width: 0; }
  h1 { margin: 0; font-size: var(--step-1); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  p { margin: 0; font-size: var(--step--2); color: var(--cream-dim); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .actions { position: relative; flex: none; display: flex; gap: 6px; }
  .felt { --sw: clamp(128px, 23cqw, 250px); flex: 1; min-height: 0; display: grid; grid-template-columns: var(--sw) minmax(0, 1fr) var(--sw); gap: 6px; padding: 4px 6px; border: 6px solid var(--brass-deep); border-radius: 30px; box-shadow: inset 0 0 0 2px var(--brass), 0 3px 0 var(--felt-950); background: radial-gradient(ellipse at 50% 30%, var(--felt-600), var(--felt-800) 85%); }
  .side { display: flex; flex-direction: column; justify-content: space-evenly; gap: 2px; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  .place { flex: none; }
  .mid { container-type: size; min-width: 0; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: safe center; gap: 4px; text-align: center; overflow-y: auto; overscroll-behavior: contain; }
  @container stage (aspect-ratio > 1) and (width < 700px) { .felt { --sw: 112px; gap: 3px; padding-inline: 4px; } }
  /* upright: seats above, centre below */
  @container stage (aspect-ratio <= 1) {
    .felt { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: auto minmax(240px, 1fr); overflow-y: auto; }
    .mid { grid-column: 1 / -1; grid-row: 2; }
    .right { grid-column: 2; grid-row: 1; }
    .side { gap: 6px; justify-content: flex-start; }
  }
  :global(.stage[data-large]) .room { overflow-y: auto; }
  :global(.stage[data-large]) header { flex-wrap: wrap; }
  :global(.stage[data-large]) h1, :global(.stage[data-large]) p { white-space: normal; overflow: visible; overflow-wrap: anywhere; }
  /* large text: the centre takes the full width and the seats sit under it, so names never break mid-word */
  :global(.stage[data-large]) .felt { flex: none; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  :global(.stage[data-large]) .mid { grid-column: 1 / -1; grid-row: 1; }
  :global(.stage[data-large]) .left { grid-column: 1; grid-row: 2; }
  :global(.stage[data-large]) .right { grid-column: 2; grid-row: 2; }
  :global(.stage[data-large]) .mid { container-type: inline-size; overflow: visible; }
</style>
