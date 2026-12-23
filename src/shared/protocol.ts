import type { Explanation } from '../core/game';
import { BOT_LEVELS, type BotLevel } from '../core/play';

/** Wire format shared by the Worker and the browser. Everything is plain JSON. */

export const MAX_MESSAGE_BYTES = 4096;
export const MAX_VOICE_BYTES = 256 * 1024;
export const VOICE_MAX_MS = 10_000;
export const VOICE_MIMES = ['audio/mp4', 'audio/webm', 'audio/ogg'] as const;

/** Codec parameters vary between browsers. Only relay the allow-listed base type. */
export function voiceMime(value: string): string | null {
  const base = value.split(';')[0]!.trim().toLowerCase();
  return (VOICE_MIMES as readonly string[]).includes(base) ? base : null;
}
export const MAX_NAME_LENGTH = 24;
export const TOKEN_PATTERN = /^[0-9a-f]{32,64}$/;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0 O 1 I L
/** 31 letters and digits, 6 long: about 887 million codes, so guessing a live table is impractical. */
export const ROOM_CODE_LENGTH = 6;
/** The host key: 12 characters from the same alphabet, shown once to the host when the table is made. */
export const HOST_KEY_LENGTH = 12;
export const HOST_KEY_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{12}$/;
export const ROOM_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;

/** Quick reactions anyone seated can send. They are shown for a moment and never stored. */
export const REACTIONS = ['\u{1F44D}', '\u{1F602}', '\u{1F62E}', '\u{1F621}', '\u{1F62D}', '\u{1F525}', '\u{1F44F}', '\u{1F91D}'] as const;

/** Fixed ids only: the wire never carries user-authored text. */
export const PHRASES = {
  win: ['lucky', 'yes', 'finally', 'good-game'],
  loss: ['next-time', 'well-played', 'not-my-day', 'you-rock'],
} as const;
export type PhraseId = (typeof PHRASES)[keyof typeof PHRASES][number];

export type ClientMessage =
  | { t: 'join'; token: string; name: string }
  /** Host: void the last recorded hand (not while a hand is being played; never in games whose hands carry over). */
  | { t: 'undo' }
  /** Host: bring back the hand just voided, as long as nothing was recorded since. */
  | { t: 'restore' }
  /** Change a name. Without `playerId` it renames you. The host may also rename computers. */
  | { t: 'rename'; name: string; playerId?: string }
  /** Host: hand the host role to another seated person (not a computer). */
  | { t: 'makeHost'; playerId: string }
  /** Host: take a person's seat away before the first hand (they can sit down again while there is room). */
  | { t: 'removePlayer'; playerId: string }
  /** A phone that lost the host's identity: give the host key shown when the table was made, and take the host seat back. */
  | { t: 'reclaim'; key: string }
  | { t: 'addBot'; level: BotLevel }
  | { t: 'removeBot'; playerId: string }
  /** Host: shuffle and deal the next hand (digital play). `turnSeconds` 0 means no time limit. */
  | { t: 'deal'; stake: number; turnSeconds: number }
  /** A busted Poker player changes their participation for the next deal. */
  | { t: 'pokerSitOut'; sittingOut: boolean }
  /** A move in the hand being played. Its shape belongs to the game's engine. */
  | { t: 'move'; move: unknown }
  | { t: 'playFor' }
  | { t: 'setup'; setup: unknown }
  | { t: 'keep'; days: 1 | 30 }
  | { t: 'voice'; mime: string; data: string; ms: number }
  | { t: 'react'; emoji: string; phrase?: never }
  | { t: 'react'; phrase: PhraseId; emoji?: never }
  | { t: 'ping' };

export interface PublicPlayer {
  id: string;
  name: string;
  /** Set for computer players. */
  bot?: BotLevel;
  connected: boolean;
}

export interface PublicRound {
  id: string;
  input: unknown;
  delta: Record<string, number>;
  edited: boolean;
  /** How the points came about (rules in force, then the steps). Absent if a game offers none or it would not add up. */
  explain?: Explanation;
}

export interface PublicHistory {
  at: number;
  by: string;
  action: 'add' | 'undo' | 'restore' | 'edit';
  roundId: string;
  reason?: string;
}

export interface RoomView {
  code: string;
  name: string;
  gameId: string;
  setup: unknown;
  playerCount: number;
  unit: string;
  players: PublicPlayer[];
  rounds: PublicRound[];
  totals: Record<string, number>;
  history: PublicHistory[];
  expiresAt: number;
  keepDays: 1 | 30;
}

/** What a phone that is not seated yet may know about a table: enough to decide whether to sit down. */
export interface LobbyInfo {
  name: string;
  gameId: string;
  seated: number;
  playerCount: number;
  /** 'open' = a seat is free; 'full' = every seat is taken; 'started' = hands have been played, so no one new can join. */
  status: 'open' | 'full' | 'started';
}

/** The hand in progress as ONE viewer may see it (their own cards only). Null when no hand has been dealt. */
export interface PlayEnvelope {
  /** Recent accepted transitions, filtered for this viewer. Revision is scoped to the hand. */
  revision?: number;
  transitions?: { revision: number; before: unknown; after: unknown }[];
  view: unknown;
  stake: number;
  handNo: number;
  /** Whose turn the viewer may see, or null when the actor is private or the hand is over. */
  toAct: string | null;
  /** The hand is still active when the viewer cannot see whose turn it is. */
  waitingForReply?: true;
  /** Everyone who still has to act (several at once in games where everyone sets a hand in secret). */
  pending: string[];
  /** When the current turn runs out (server time), or null when there is no time limit. */
  turnEndsAt: number | null;
  /** True when the finished hand could not be added to the totals. */
  unscored: boolean;
  /** Whether this viewer chose to sit out the next Poker deal. */
  sittingOutNext?: true;
}

export function isPlayRunning(play: PlayEnvelope | null): boolean {
  return play !== null && (play.toAct !== null || play.waitingForReply === true);
}

/** Server time and, when visible, the player who needs a stand-in. */
export interface PlayForOffer {
  availableAt: number;
  playerId?: string;
}

export type ServerMessage =
  | { t: 'state'; room: RoomView; you: { playerId: string | null; isHost: boolean }; now: number; play: PlayEnvelope | null; playFor?: PlayForOffer[] }
  | { t: 'error'; code: string; message: string }
  /** Sent to a phone that is not seated (yet): the table it opened, and whether it can sit down. */
  | { t: 'lobby'; lobby: LobbyInfo }
  | { t: 'voice'; from: string; mime: string; data: string; ms: number; id: string }
  | { t: 'react'; from: string; emoji: string; phrase?: never }
  | { t: 'react'; from: string; phrase: PhraseId; emoji?: never }
  | { t: 'pong' };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Clean a display name: trims, collapses spaces, strips control characters. Returns null if unusable. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // control characters (U+0000 to U+001F and U+007F) are removed
  const name = value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  return name.length >= 1 && name.length <= MAX_NAME_LENGTH ? name : null;
}

/** Narrow an untrusted value to a ClientMessage, or null. Game-specific input is validated later by the game. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (!isRecord(raw) || typeof raw.t !== 'string') return null;
  switch (raw.t) {
    case 'join':
      if (typeof raw.token !== 'string' || !TOKEN_PATTERN.test(raw.token)) return null;
      return typeof raw.name === 'string' ? { t: 'join', token: raw.token, name: raw.name } : null;
    case 'undo':
      return { t: 'undo' };
    case 'restore':
      return { t: 'restore' };
    case 'rename':
      if (typeof raw.name !== 'string') return null;
      return typeof raw.playerId === 'string' ? { t: 'rename', name: raw.name, playerId: raw.playerId } : { t: 'rename', name: raw.name };
    case 'makeHost':
      return typeof raw.playerId === 'string' ? { t: 'makeHost', playerId: raw.playerId } : null;
    case 'removePlayer':
      return typeof raw.playerId === 'string' ? { t: 'removePlayer', playerId: raw.playerId } : null;
    case 'reclaim':
      return typeof raw.key === 'string' && HOST_KEY_PATTERN.test(raw.key) ? { t: 'reclaim', key: raw.key } : null;
    case 'addBot':
      return typeof raw.level === 'string' && (BOT_LEVELS as readonly string[]).includes(raw.level) ? { t: 'addBot', level: raw.level as BotLevel } : null;
    case 'removeBot':
      return typeof raw.playerId === 'string' ? { t: 'removeBot', playerId: raw.playerId } : null;
    case 'deal':
      return finite(raw.stake) && finite(raw.turnSeconds) ? { t: 'deal', stake: raw.stake, turnSeconds: raw.turnSeconds } : null;
    case 'pokerSitOut':
      return typeof raw.sittingOut === 'boolean' ? { t: 'pokerSitOut', sittingOut: raw.sittingOut } : null;
    case 'playFor':
      return { t: 'playFor' };
    case 'move':
      return isRecord(raw.move) ? { t: 'move', move: raw.move } : null;
    case 'setup':
      return isRecord(raw.setup) ? { t: 'setup', setup: raw.setup } : null;
    case 'keep':
      return raw.days === 1 || raw.days === 30 ? { t: 'keep', days: raw.days } : null;
    case 'voice': {
      const mime = typeof raw.mime === 'string' ? voiceMime(raw.mime) : null;
      if (!mime || typeof raw.data !== 'string' || !finite(raw.ms) || raw.ms < 500 || raw.ms > VOICE_MAX_MS + 500) return null;
      if (!raw.data.length || raw.data.length > MAX_VOICE_BYTES || raw.data.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(raw.data)) return null;
      const msg = { t: 'voice' as const, mime, data: raw.data, ms: raw.ms };
      return new TextEncoder().encode(JSON.stringify(msg)).byteLength <= MAX_VOICE_BYTES ? msg : null;
    }
    case 'react':
      if ('phrase' in raw) return !('emoji' in raw) && typeof raw.phrase === 'string' && ([...PHRASES.win, ...PHRASES.loss] as readonly string[]).includes(raw.phrase) ? { t: 'react', phrase: raw.phrase as PhraseId } : null;
      return typeof raw.emoji === 'string' && (REACTIONS as readonly string[]).includes(raw.emoji) ? { t: 'react', emoji: raw.emoji } : null;
    case 'ping':
      return { t: 'ping' };
    default:
      return null;
  }
}
