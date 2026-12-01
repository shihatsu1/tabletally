import { MAX_VOICE_BYTES, VOICE_MAX_MS, voiceMime, type ClientMessage, type ServerMessage } from '../../shared/protocol';
import { getItem, setItem } from './storage';

type Incoming = Extract<ServerMessage, { t: 'voice' }>;
type Clip = { id: string; from: string; url: string; ms: number };
export const voice = $state({
  on: getItem('tt.voice') !== '0',
  speaking: null as string | null,
  latest: {} as Record<string, Clip>,
  recording: false,
  pending: false,
  remaining: VOICE_MAX_MS,
  notice: '',
});

let audio: HTMLAudioElement | null = null;
let queue: Clip[] = [];
let finish: (() => void) | null = null;
const clips = new Map<string, Clip>();
const expiry = new Map<string, ReturnType<typeof setTimeout>>();

/** The app owns exactly one audio element, including the initial gesture unlock. */
export function attachVoiceAudio(element: HTMLAudioElement): () => void {
  audio = element;
  const unlock = () => {
    if (finish || !audio) return;
    // A tiny silent WAV unlocks this same element without depending on the effects AudioContext.
    audio.src = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==';
    void audio.play().then(() => { if (!finish) audio?.pause(); }).catch(() => undefined);
  };
  // Touch activation is granted on release on Safari, rather than on pointerdown.
  const gesture = () => {
    unlock();
    document.removeEventListener('pointerup', gesture, true);
    document.removeEventListener('keydown', gesture, true);
  };
  document.addEventListener('pointerup', gesture, true);
  document.addEventListener('keydown', gesture, true);
  return () => {
    clearVoice();
    audio = null;
    document.removeEventListener('pointerup', gesture, true);
    document.removeEventListener('keydown', gesture, true);
  };
}

function playNext(): void {
  if (finish || !audio) return;
  const clip = queue.shift();
  if (!clip) return;
  const element = audio;
  voice.speaking = clip.from;
  let timer: ReturnType<typeof setTimeout>;
  const done = () => {
    if (finish !== done) return;
    clearTimeout(timer);
    element.onended = null;
    element.onerror = null;
    element.pause();
    finish = null;
    voice.speaking = null;
    playNext();
  };
  finish = done;
  element.onended = done;
  element.onerror = done;
  element.src = clip.url;
  timer = setTimeout(done, clip.ms + 3000);
  void element.play().catch(done); // Keep the last clip available for a gesture-driven replay.
}

export function setVoice(on: boolean): void {
  voice.on = on;
  setItem('tt.voice', on ? '1' : '0');
  if (!on) {
    queue = [];
    finish?.();
  }
}

export function replayVoice(from: string): void {
  const clip = voice.latest[from];
  if (!clip) return;
  queue = [clip];
  if (finish) finish();
  else playNext();
}

export function enqueueVoice(msg: Incoming, ownId: string | null): void {
  const mime = voiceMime(msg.mime);
  if (!mime) return;
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    const binary = atob(msg.data);
    bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch { return; }
  const clip: Clip = { id: msg.id, from: msg.from, ms: msg.ms, url: URL.createObjectURL(new Blob([bytes], { type: mime })) };
  clips.set(clip.id, clip);
  voice.latest = { ...voice.latest, [msg.from]: clip };
  expiry.set(clip.id, setTimeout(() => forget(clip), 60_000));
  // The sender gets confirmation and replay, without hearing their own voice automatically.
  if (voice.on && msg.from !== ownId) {
    queue.push(clip);
    playNext();
  }
}

function forget(clip: Clip): void {
  clearTimeout(expiry.get(clip.id));
  expiry.delete(clip.id);
  clips.delete(clip.id);
  queue = queue.filter((c) => c.id !== clip.id);
  if (audio?.getAttribute('src') === clip.url) finish?.();
  URL.revokeObjectURL(clip.url);
  if (voice.latest[clip.from]?.id === clip.id) {
    const next = { ...voice.latest };
    delete next[clip.from];
    voice.latest = next;
  }
}

export function discardVoice(): void {
  dismissed = true;
  voice.notice = '';
  cancelVoice();
}

export function clearVoice(): void {
  discardVoice();
  voice.notice = '';
  queue = [];
  finish?.();
  for (const clip of clips.values()) forget(clip);
  audio?.removeAttribute('src');
}

export const canRecordVoice = (): boolean => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
let attempt = 0;
const AAC = 'audio/mp4;codecs=mp4a.40.2';
let aacFailed = false;
let requests = 0; // microphone requests, so a late answer can tell whether a newer one replaced it
let dismissed = false; // the user chose Discard, or left the table
let recorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
let clock: ReturnType<typeof setInterval> | undefined;
let stoppedAt = 0;
let startedAt = 0;
let discard = false;

function stopTracks(): void {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
}

export async function startVoice(send: (msg: ClientMessage) => boolean): Promise<void> {
  if (voice.pending || voice.recording) return;
  const token = ++attempt;
  const request = ++requests;
  dismissed = false;
  voice.notice = '';
  voice.pending = true;
  discard = false;
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    if (token !== attempt || !voice.pending) {
      mic.getTracks().forEach((track) => track.stop());
      // The permission dialog takes the finger off the button: say what to do next instead of nothing.
      if (request === requests && !dismissed) voice.notice = 'voice.ready';
      return;
    }
    stream = mic;
    // AAC plays on every phone, so it comes first. Chrome's AAC encoder can fail to start; then Opus takes over.
    const make = (): MediaRecorder => {
    const preferred = (aacFailed ? ['audio/webm;codecs=opus', 'audio/mp4'] : [AAC, 'audio/webm;codecs=opus', 'audio/mp4'])
      .find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(mic, { ...(preferred ? { mimeType: preferred } : {}), audioBitsPerSecond: 24_000 });
    const chunks: BlobPart[] = [];
    rec.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    rec.onerror = () => {
      const retry = preferred === AAC && !aacFailed;
      if (preferred === AAC) aacFailed = true;
      if (token !== attempt) return;
      if (retry && voice.recording && recorder === rec) {
        // Still being held: carry on with a new recorder on the same microphone.
        rec.ondataavailable = null;
        rec.onstop = null;
        try {
          recorder = make();
          recorder.start();
          return;
        } catch { /* fall through to the error notice */ }
      }
      voice.notice = 'voice.failed';
      cancelVoice();
    };
    rec.onstop = () => {
      if (token === attempt && voice.recording) stopVoice();
      mic.getTracks().forEach((track) => track.stop());
      if (stream === mic) stream = null;
      const ms = Math.min(VOICE_MAX_MS, Math.round(stoppedAt - startedAt));
      if (discard || token !== attempt) return;
      if (ms < 500) { voice.notice = 'voice.hint'; return; }
      const mime = voiceMime(rec.mimeType);
      if (!mime) { voice.notice = 'voice.failed'; return; }
      const blob = new Blob(chunks, { type: mime });
      if (!blob.size) { voice.notice = 'voice.failed'; return; }
      if (blob.size > MAX_VOICE_BYTES) { voice.notice = 'voice.tooLarge'; return; }
      const reader = new FileReader();
      reader.onerror = () => { if (token === attempt) voice.notice = 'voice.failed'; };
      reader.onload = () => {
        if (token !== attempt) return;
        const data = String(reader.result).split(',')[1] ?? '';
        const msg: ClientMessage = { t: 'voice', mime, data, ms };
        if (new TextEncoder().encode(JSON.stringify(msg)).byteLength > MAX_VOICE_BYTES) voice.notice = 'voice.tooLarge';
        else send(msg);
      };
      reader.readAsDataURL(blob);
    };
    return rec;
    };
    let rec = make();
    recorder = rec;
    startedAt = performance.now();
    voice.remaining = VOICE_MAX_MS;
    try {
      rec.start();
    } catch (error) {
      if (aacFailed) throw error;
      aacFailed = true;
      rec = make();
      recorder = rec;
      rec.start();
    }
    voice.pending = false;
    voice.recording = true;
    stopTimer = setTimeout(() => stopVoice(), VOICE_MAX_MS);
    clock = setInterval(() => { voice.remaining = Math.max(0, VOICE_MAX_MS - (performance.now() - startedAt)); }, 50);
  } catch {
    if (request === requests && !dismissed) voice.notice = 'voice.permission';
    if (token === attempt) cancelVoice();
  }
}

export function stopVoice(cancel = false): void {
  if (voice.pending) {
    ++attempt; // Release can precede the permission result. The arriving stream must be stopped.
    voice.pending = false;
    if (!cancel) voice.notice = 'voice.hint';
  }
  if (!voice.recording) {
    recorder = null;
    stopTracks();
    return;
  }
  discard = cancel;
  clearTimeout(stopTimer);
  clearInterval(clock);
  stoppedAt = performance.now();
  voice.recording = false;
  if (recorder?.state === 'recording') recorder.stop();
  recorder = null;
  stopTracks();
}

export function cancelVoice(): void {
  ++attempt; // Also discard an in-flight FileReader result on leave/unmount.
  stopVoice(true);
}
