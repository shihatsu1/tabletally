import type {} from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientMessage } from '../src/shared/protocol';

type VoiceModule = typeof import('../src/web/lib/voice.svelte');
let api: VoiceModule;
let trackStop: ReturnType<typeof vi.fn>;
let getUserMedia: ReturnType<typeof vi.fn>;
let recorders: FakeRecorder[];

class FakeRecorder {
  static isTypeSupported = (mime: string) => mime.startsWith('audio/mp4');
  state = 'inactive';
  mimeType: string;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  constructor(_stream: MediaStream, options: MediaRecorderOptions) {
    this.mimeType = `${options.mimeType ?? 'audio/ogg'};codecs=example`;
    recorders.push(this);
  }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    queueMicrotask(() => {
      this.ondataavailable?.({ data: new Blob(['clip']) });
      this.onstop?.();
    });
  }
}

class FakeReader {
  result: string | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL() {
    this.result = 'data:audio/mp4;base64,Y2xpcA==';
    queueMicrotask(() => this.onload?.());
  }
}

class FakeAudio {
  src = '';
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  getAttribute() { return this.src; }
  removeAttribute() { this.src = ''; }
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  recorders = [];
  trackStop = vi.fn();
  getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: trackStop }] });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('FileReader', FakeReader);
  api = await import('../src/web/lib/voice.svelte');
});
afterEach(() => {
  api.clearVoice();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const flush = async () => { await vi.advanceTimersByTimeAsync(0); };
const incoming = (id: string, from = 'p2') => ({ t: 'voice' as const, id, from, mime: 'audio/mp4;codecs=mp4a.40.2', ms: 1000, data: 'Y2xpcA==' });

describe('voice recorder lifecycle', () => {
  it('discards a permission result after release and stops every arriving track', async () => {
    let resolve!: (mic: unknown) => void;
    getUserMedia.mockReturnValue(new Promise((r) => { resolve = r; }));
    const send = vi.fn();
    const starting = api.startVoice(send);
    expect(api.voice.pending).toBe(true);
    api.stopVoice();
    resolve({ getTracks: () => [{ stop: trackStop }] });
    await starting;
    expect(recorders).toHaveLength(0);
    expect(trackStop).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });
  it('prefers AAC in MP4, cleans codec parameters, encodes via FileReader and stops tracks', async () => {
    const send = vi.fn<(msg: ClientMessage) => boolean>().mockReturnValue(true);
    await api.startVoice(send);
    expect(recorders[0]!.mimeType).toBe('audio/mp4;codecs=mp4a.40.2;codecs=example');
    await vi.advanceTimersByTimeAsync(900);
    api.stopVoice();
    await flush();
    expect(send).toHaveBeenCalledWith({ t: 'voice', mime: 'audio/mp4', data: 'Y2xpcA==', ms: 900 });
    expect(trackStop).toHaveBeenCalled();
    expect(api.voice.recording).toBe(false);
  });
  it('carries on with Opus when the AAC encoder fails mid-hold, and stays on it', async () => {
    vi.stubGlobal('MediaRecorder', class extends FakeRecorder { static override isTypeSupported = () => true; });
    const send = vi.fn().mockReturnValue(true);
    await api.startVoice(send);
    recorders[0]!.onerror?.();
    expect(recorders[1]!.mimeType).toBe('audio/webm;codecs=opus;codecs=example');
    expect(api.voice.recording).toBe(true);
    await vi.advanceTimersByTimeAsync(900);
    api.stopVoice();
    await flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ mime: 'audio/webm' }));
    await api.startVoice(send);
    expect(recorders[2]!.mimeType).toBe('audio/webm;codecs=opus;codecs=example');
  });
  it('falls back to Opus when the AAC recorder throws on start', async () => {
    vi.stubGlobal('MediaRecorder', class extends FakeRecorder {
      static override isTypeSupported = () => true;
      override start() {
        if (this.mimeType.includes('mp4a')) throw new Error('NotSupportedError');
        super.start();
      }
    });
    await api.startVoice(vi.fn().mockReturnValue(true));
    expect(recorders[1]!.mimeType).toBe('audio/webm;codecs=opus;codecs=example');
    expect(api.voice.recording).toBe(true);
  });
  it('says what to do when the permission dialog interrupts the press, or is refused', async () => {
    let resolve!: (mic: unknown) => void;
    getUserMedia.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const first = api.startVoice(vi.fn());
    api.cancelVoice(); // pointercancel or blur from the dialog
    resolve({ getTracks: () => [{ stop: trackStop }] });
    await first;
    expect(api.voice.notice).toBe('voice.ready');
    expect(recorders).toHaveLength(0);
    let reject!: (error: Error) => void;
    getUserMedia.mockReturnValueOnce(new Promise((_r, r) => (reject = r)));
    const second = api.startVoice(vi.fn());
    api.cancelVoice();
    reject(new Error('NotAllowedError'));
    await second;
    expect(api.voice.notice).toBe('voice.permission');
  });
  it('stops at ten seconds without waiting for release', async () => {
    const send = vi.fn().mockReturnValue(true);
    await api.startVoice(send);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(api.voice.recording).toBe(false);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ ms: 10_000 }));
    expect(trackStop).toHaveBeenCalled();
  });
  it('discards cancelled and short clips, including cancellation while stop is draining', async () => {
    const send = vi.fn().mockReturnValue(true);
    await api.startVoice(send);
    await vi.advanceTimersByTimeAsync(100);
    api.stopVoice();
    await flush();
    expect(api.voice.notice).toBe('voice.hint');
    expect(send).not.toHaveBeenCalled();
    await api.startVoice(send);
    await vi.advanceTimersByTimeAsync(900);
    api.stopVoice();
    api.cancelVoice();
    await flush();
    expect(send).not.toHaveBeenCalled();
  });
  it('stops the microphone if constructing the recorder fails', async () => {
    class BrokenRecorder extends FakeRecorder {
      constructor(stream: MediaStream, options: MediaRecorderOptions) {
        super(stream, options);
        throw new Error('codec unavailable');
      }
    }
    vi.stubGlobal('MediaRecorder', BrokenRecorder);
    await api.startVoice(vi.fn());
    expect(trackStop).toHaveBeenCalled();
    expect(api.voice.pending).toBe(false);
    expect(api.voice.recording).toBe(false);
  });
  it('reports a too-large encoded frame instead of silently losing the clip', async () => {
    class LargeReader extends FakeReader {
      readAsDataURL() {
        this.result = 'data:audio/mp4;base64,' + 'A'.repeat(256 * 1024);
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('FileReader', LargeReader);
    const send = vi.fn().mockReturnValue(true);
    await api.startVoice(send);
    await vi.advanceTimersByTimeAsync(900);
    api.stopVoice();
    await flush();
    expect(send).not.toHaveBeenCalled();
    expect(api.voice.notice).toBe('voice.tooLarge');
  });
});

describe('shared voice playback', () => {
  it('unlocks and reuses one audio element, and voice off suppresses incoming autoplay', async () => {
    const element = new FakeAudio();
    api.attachVoiceAudio(element as unknown as HTMLAudioElement);
    document.dispatchEvent(new Event('pointerup'));
    await flush();
    expect(element.play).toHaveBeenCalledOnce();
    api.setVoice(false);
    api.enqueueVoice(incoming('one'), 'p1');
    expect(element.play).toHaveBeenCalledOnce();
    api.replayVoice('p2');
    expect(element.play).toHaveBeenCalledTimes(2);
    expect(element.src).toMatch(/^blob:/);
  });
  it('rejected playback keeps replay available and does not block the next clip', async () => {
    const element = new FakeAudio();
    element.play.mockRejectedValueOnce(new Error('gesture required'));
    api.attachVoiceAudio(element as unknown as HTMLAudioElement);
    api.enqueueVoice(incoming('one'), 'p1');
    api.enqueueVoice(incoming('two', 'p3'), 'p1');
    await flush();
    expect(element.play).toHaveBeenCalledTimes(2);
    expect(api.voice.speaking).toBe('p3');
    expect(api.voice.latest.p2).toBeDefined();
    api.replayVoice('p2');
    expect(api.voice.speaking).toBe('p2');
  });
  it('plays multiple messages from the same player in arrival order', () => {
    const element = new FakeAudio();
    api.attachVoiceAudio(element as unknown as HTMLAudioElement);
    api.enqueueVoice(incoming('one'), 'p1');
    const firstUrl = element.src;
    api.enqueueVoice(incoming('two'), 'p1');
    expect(element.src).toBe(firstUrl);
    expect(element.play).toHaveBeenCalledOnce();
    element.onended?.();
    expect(element.src).not.toBe(firstUrl);
    expect(element.play).toHaveBeenCalledTimes(2);
  });
  it('advances on error, ended, or a stuck clip timeout, and expires clips', async () => {
    const element = new FakeAudio();
    api.attachVoiceAudio(element as unknown as HTMLAudioElement);
    api.enqueueVoice(incoming('one'), 'p1');
    api.enqueueVoice(incoming('two', 'p3'), 'p1');
    element.onerror?.();
    expect(api.voice.speaking).toBe('p3');
    element.onended?.();
    expect(api.voice.speaking).toBeNull();
    api.enqueueVoice(incoming('three'), 'p1');
    api.enqueueVoice(incoming('four', 'p3'), 'p1');
    await vi.advanceTimersByTimeAsync(4000);
    expect(api.voice.speaking).toBe('p3');
    await vi.advanceTimersByTimeAsync(56_000);
    expect(api.voice.latest).toEqual({});
    expect(api.voice.speaking).toBeNull();
  });
});
