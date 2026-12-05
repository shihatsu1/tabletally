<script lang="ts">
  import type { PublicRound, RoomView } from '../../shared/protocol';
  import type { ExplainItem } from '../../core/game';
  import { displayName, plain } from '../lib/format';
  import { t } from '../lib/i18n.svelte';
  import { payoutLabels, payoutRows } from '../lib/payout';

  let { room, round, words }: { room: RoomView; round: PublicRound; words: (item: ExplainItem) => string } = $props();
  const data = $derived(round.explain ? payoutRows(round.explain, room.players.map((p) => p.id), round.delta, (key) => payoutLabels[key]) : null);
  const largest = $derived(Math.max(0, ...room.players.map((p) => round.delta[p.id] ?? 0)));
</script>

{#if data?.reconciled}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex: keyboard users need to scroll the table -->
  <div class="payout-scroll" role="region" aria-label={t('room.payoutTitle')} tabindex="0">
    <table style:min-width="{room.players.length > 4 ? 120 + room.players.length * 65 : 360}px">
      <caption class="sr">{t('room.payoutTitle')}</caption>
      <thead><tr><th scope="col">{t('payout.category')}</th>{#each room.players as player (player.id)}<th scope="col" title={displayName(player.name)}><span class="player">{displayName(player.name)}</span>{#if largest > 0 && round.delta[player.id] === largest}<span class="crown" aria-label={t('payout.highest')} title={t('payout.highest')}>♛</span>{/if}</th>{/each}</tr></thead>
      <tbody>
        {#each data.rows as row (row.id)}
          <tr><th scope="row">{row.labelKey ? t(row.labelKey) : words(row.item)}</th>{#each room.players as player (player.id)}{@const value = row.cells[player.id] ?? 0}<td class:pos={value > 0} class:neg={value < 0}>{#if value !== 0}<span class="sr">{value > 0 ? t('payout.plus') : t('payout.minus')} </span>{plain(Math.abs(value))}{/if}</td>{/each}</tr>
        {/each}
        <tr class="total"><th scope="row">{t('payout.total')}</th>{#each room.players as player (player.id)}{@const value = data.total[player.id] ?? 0}<td class:pos={value > 0} class:neg={value < 0}>{#if value !== 0}<span class="sr">{value > 0 ? t('payout.plus') : t('payout.minus')} </span>{plain(Math.abs(value))}{/if}</td>{/each}</tr>
      </tbody>
    </table>
  </div>
{/if}

<style>
  .payout-scroll { max-width: 100%; overflow-x: auto; container-type: inline-size; margin-bottom: 10px; }
  table { border-collapse: separate; border-spacing: 0; width: 100%; table-layout: fixed; font-size: .85rem; font-variant-numeric: tabular-nums; }
  th, td { padding: 7px 5px; border-bottom: 1px solid color-mix(in srgb, var(--line) 40%, transparent); text-align: right; overflow-wrap: anywhere; }
  th:first-child { position: sticky; left: 0; z-index: 1; width: 32%; text-align: left; background: var(--bg-deep); }
  thead th { color: var(--text-dim); }
  thead th:not(:first-child) { white-space: normal; line-height: 1.15; vertical-align: bottom; }
  .player { display: inline; overflow-wrap: anywhere; }
  .crown { color: var(--brass); margin-left: 2px; }
  td.pos::before, td.neg::before { content: ""; display: inline-block; margin-right: 3px; border-inline: 4px solid transparent; vertical-align: middle; }
  td.pos::before { border-bottom: 6px solid var(--pos); }
  td.neg::before { border-top: 6px solid var(--neg); }
  .total { font-weight: 700; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
