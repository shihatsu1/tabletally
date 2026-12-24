<script lang="ts">
  import Home from '../components/Home.svelte';
  import Room from '../components/Room.svelte';
  import { setLang, setLargeText } from '../lib/i18n.svelte';
  import { finale } from '../lib/finale.svelte';
  import { session } from '../lib/session.svelte';
  import { reach, sceneList } from './scenes';

  const params = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const id = params.get('id');
  const globals = window as Window & { __ttScenes?: typeof sceneList; __ttReady?: boolean; __ttUnreachable?: boolean; __ttViewer?: { id: string; name: string; total: number; players: { id: string; name: string }[] }; __ttHasHand?: boolean };
  globals.__ttScenes = sceneList;
  globals.__ttReady = false;
  setLargeText(params.get('large') === '1', false);
  setLang(params.get('lang') === 'fil' ? 'tl' : 'en');
  document.documentElement.dataset.theme = params.get('theme') === 'light' ? 'light' : 'dark';
  // what a phone that is not seated sees (open / full / started), and the home page itself (no room needed)
  const lobbyStatus = id?.startsWith('lobby-join-') ? (id.slice(11) as 'open' | 'full' | 'started') : null;
  const showHome = id === 'home' || id === 'home-more';
  const result = id && !lobbyStatus && !showHome ? reach(id, Number(params.get('n') ?? 4), params) : null;
  if (result?.finale) {
    finale.updatePlay(result.finale.update, { freezeAt: result.finale.step });
  }
  if (id && result) Object.assign(session, { status: params.get('conn') === 'reconnecting' || id === 'reconnecting' ? 'reconnecting' : 'live', code: 'DEVFIX', room: result.room, play: result.play, you: { playerId: result.viewer, isHost: result.viewer === 'p1' }, clockOffset: 0, lobby: null, error: null });
  if (result) globals.__ttViewer = { id: result.viewer, name: result.room.players.find(p => p.id === result.viewer)?.name ?? '', total: finale.showRoom(result.room)?.totals[result.viewer] ?? 0, players: result.room.players };
  if (lobbyStatus) Object.assign(session, { status: 'live', code: 'DEVFIX', room: null, play: null, you: null, error: null, lobby: { name: params.get('names') === 'long' ? 'W'.repeat(40) : 'Friday night', gameId: 'pusoy-dos', seated: lobbyStatus === 'open' ? 2 : 4, playerCount: 4, status: lobbyStatus } });
  globals.__ttHasHand = !!result?.play;
  globals.__ttUnreachable = !!id && !result && !lobbyStatus && !showHome;
  globals.__ttReady = true;
</script>

{#if result || lobbyStatus}<Room code="DEVFIX" />{:else if showHome}<Home />{/if}
