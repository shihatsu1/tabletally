<script lang="ts">
  import type { PusoySetup } from '../../../games/pusoy';
  import { t } from '../../lib/i18n.svelte';
  let { setup, onchange }: { setup: PusoySetup; playerCount: number; onchange: (next: PusoySetup) => void } = $props();
  const PICKS = {
    fixed: { system: 'fixed', majorityBonus: 0, scoopBonus: 0 },
    '1-6': { system: '1-6', majorityBonus: 0, scoopBonus: 3 },
  } as const;
  const pick = $derived(setup.system === '1-6' ? '1-6' : setup.system === 'fixed' ? 'fixed' : null);
</script>
<fieldset><legend>{t('opt.pusoySystem')}</legend>
  {#each ['fixed', '1-6'] as k (k)}<button type="button" class="ghost" aria-pressed={pick === k} onclick={() => onchange({ ...setup, ...PICKS[k as 'fixed' | '1-6'] })}>{t(`opt.pusoySystem.${k}`)}</button>{/each}
  <small class="dim">{t(`opt.pusoySystem.${pick ?? 'fixed'}.help`)}</small>
</fieldset>
<p class="dim">{t('pusoy.royalties.on')} — {t(`pusoy.mode.${setup.royaltyMode}`)}</p>
