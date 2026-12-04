<script lang="ts">
  import { onMount } from 'svelte';
  import { VOICE_MAX_MS } from '../../shared/protocol';
  import { t } from '../lib/i18n.svelte';
  import { send, session } from '../lib/session.svelte';
  import { voice, canRecordVoice, startVoice, stopVoice, cancelVoice, discardVoice } from '../lib/voice.svelte';
  import Icon from './Icon.svelte';

  let { header = false }: { header?: boolean } = $props();
  let supported = $state(false);
  let held = false;
  let pointer: number | null = null;
  let button = $state<HTMLButtonElement>();
  function begin() {
    if (held) return;
    held = true;
    void startVoice(send);
  }
  function end(cancel = false) {
    if (!held) return;
    held = false;
    pointer = null;
    if (cancel) cancelVoice();
    else stopVoice();
  }
  function down(event: PointerEvent) {
    if (event.button !== 0 || held) return;
    event.preventDefault();
    pointer = event.pointerId;
    button?.setPointerCapture(event.pointerId);
    begin();
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== pointer) return;
    const box = button?.getBoundingClientRect();
    if (!box) return;
    if (event.clientX < box.left - 20 || event.clientX > box.right + 20 || event.clientY < box.top - 20 || event.clientY > box.bottom + 20) end(true);
  }
  $effect(() => {
    if (!voice.notice) return;
    const timer = setTimeout(() => (voice.notice = ''), 4500);
    return () => clearTimeout(timer);
  });
  onMount(() => {
    supported = canRecordVoice();
    const hidden = () => { if (document.hidden) end(true); };
    const blur = () => end(true);
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('blur', blur);
    return () => {
      end(true);
      cancelVoice();
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('blur', blur);
    };
  });
</script>

{#if supported}
  <div class="voice-control" class:header>
    <button type="button" class="ghost mic" class:recording={voice.recording} bind:this={button}
      disabled={session.status !== 'live'} aria-label={t('voice.hold')} aria-pressed={voice.recording}
      onpointerdown={down} onpointermove={move} onpointerup={(e) => e.pointerId === pointer && end()}
      onpointercancel={() => end(true)} onlostpointercapture={() => end(true)}
      oncontextmenu={(e) => e.preventDefault()}
      onkeydown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) begin(); } }}
      onkeyup={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); end(); } }}
      onblur={() => end(true)}>
      <Icon name="mic" />
      {#if voice.recording}
        <svg class="ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19" pathLength="1" stroke-dasharray="1" stroke-dashoffset={1 - voice.remaining / VOICE_MAX_MS} /></svg>
      {/if}
    </button>
    {#if voice.pending || voice.recording || voice.notice}
      <div class="notice" role="status">
        {#if voice.recording}{t('voice.recording', { n: Math.ceil(voice.remaining / 1000) })}
        {:else if voice.pending}{t('voice.permissionWait')}
        {:else}{t(voice.notice)}{/if}
        {#if voice.recording || voice.pending}<button type="button" class="ghost" onclick={() => { end(true); discardVoice(); }}>{t('voice.cancel')}</button>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .voice-control { flex: none; }
  .header .notice { position: absolute; top: 100%; right: 0; z-index: 30; max-width: calc(100cqw - 24px); }
  .mic { width: 44px; height: 44px; min-height: 44px; padding: 0; display: grid; place-items: center; color: var(--accent); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
  .mic :global(svg) { grid-area: 1 / 1; }
  .recording { color: var(--neg); }
  .ring { width: 44px; height: 44px; pointer-events: none; transform: rotate(-90deg); }
  circle { fill: none; stroke: currentColor; stroke-width: 2; }
  .notice { padding: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg); color: var(--text); text-align: center; font-size: .85rem; }
</style>
