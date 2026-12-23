<script lang="ts">
  import type { PusoyDosSetup } from '../../../games/pusoy-dos';
  import { t } from '../../lib/i18n.svelte';
  let { setup, playerCount, onchange }: { setup: PusoyDosSetup; playerCount: number; onchange: (next: PusoyDosSetup) => void } = $props();
  const penaltiesOn = $derived(setup.scoring === 'cards-left');
</script>
<p>{t('opt.scoring.winner-take-all')}</p>
<label class="opt" class:on={penaltiesOn}>
  <input type="checkbox" checked={penaltiesOn} onchange={(e) => onchange({ ...setup, scoringVersion: 2, scoring: e.currentTarget.checked ? 'cards-left' : 'winner-take-all', settlement: 'winner-only' })} />
  <span><strong>{t('opt.penalties')}</strong><small class="dim">{t('opt.penalties.perCard')}</small></span>
</label>
{#if setup.scoring !== 'placement'}
  <label class="opt" class:on={setup.deuce !== 'off'}>
    <input type="checkbox" checked={setup.deuce !== 'off'} onchange={(e) => onchange({ ...setup, deuce: e.currentTarget.checked ? setup.deuceDefault ?? 'pow2' : 'off' })} />
    <span><strong>{t('opt.deuce')}</strong><small class="dim">{t('opt.deuce.help')}</small></span>
  </label>
  {#if setup.deuce !== 'off'}
    <fieldset aria-label={t('opt.deuce')}>
      {#each ['double-once', 'pow2'] as const as mode (mode)}
        <button type="button" class="ghost" aria-pressed={setup.deuce === mode} onclick={() => onchange({ ...setup, deuce: mode })}>{t(`opt.deuce.${mode}`)}</button>
      {/each}
    </fieldset>
  {/if}
{/if}
<fieldset><legend>{t('opt.suits')}</legend>
  {#each ['ph', 'intl'] as o (o)}<button type="button" class="ghost" aria-pressed={(setup.suitOrder ?? 'ph') === o} onclick={() => onchange({ ...setup, suitOrder: o as 'ph' | 'intl' })}>{t(`opt.suits.${o}`)}</button>{/each}
  <small class="dim">{t(`opt.suits.${setup.suitOrder ?? 'ph'}.help`)}</small>
</fieldset>
{#if playerCount === 3}
  <fieldset><legend>{t('opt.hand')}</legend>
    {#each [13, 17] as n}<button type="button" class="ghost" aria-pressed={setup.startingHand === n} onclick={() => onchange({ ...setup, startingHand: n })}>{n}</button>{/each}
  </fieldset>
{/if}
