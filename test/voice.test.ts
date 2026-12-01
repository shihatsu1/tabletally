import { describe, expect, it } from 'vitest';
import { MAX_VOICE_BYTES, parseClientMessage, voiceMime } from '../src/shared/protocol';
import { VoiceGate } from '../src/worker/limits';

const clip = { t: 'voice', mime: 'audio/mp4', data: 'AAAA', ms: 1000 };
describe('voice protocol', () => {
  it('accepts only base allow-listed types and strips codec parameters', () => {
    for (const mime of ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/ogg']) {
      expect(parseClientMessage({ ...clip, mime })).toEqual({ ...clip, mime: voiceMime(mime) });
    }
    expect(parseClientMessage({ ...clip, mime: 'text/html;audio/mp4' })).toBeNull();
    expect(parseClientMessage({ ...clip, mime: null })).toBeNull();
  });
  it('accepts boundary durations but rejects short, long, non-finite and non-number durations', () => {
    for (const ms of [500, 10_000, 10_500]) expect(parseClientMessage({ ...clip, ms })).not.toBeNull();
    for (const ms of [499, 10_501, NaN, Infinity, '1000', null]) expect(parseClientMessage({ ...clip, ms })).toBeNull();
  });
  it('checks base64 including padding and nonempty data', () => {
    for (const data of ['AA==', 'AAA=', 'AAAA']) expect(parseClientMessage({ ...clip, data })).not.toBeNull();
    for (const data of ['', 'A', 'AAA', 'A===', 'AA=A', '!!!!', 'AA\n=', 'data:audio/mp4;base64,AAAA', null]) {
      expect(parseClientMessage({ ...clip, data })).toBeNull();
    }
  });
  it('caps the entire frame, accepting 70 KiB while rejecting more than 256 KiB', () => {
    expect(parseClientMessage({ ...clip, data: 'A'.repeat(70 * 1024) })).not.toBeNull();
    expect(parseClientMessage({ ...clip, data: 'A'.repeat(MAX_VOICE_BYTES) })).toBeNull();
    expect(parseClientMessage({ ...clip, data: 'A'.repeat(MAX_VOICE_BYTES + 4) })).toBeNull();
  });
});

describe('per-player VoiceGate', () => {
  it('requires a 3-second gap and keeps players independent', () => {
    const gate = new VoiceGate();
    expect(gate.allow('p1', 0)).toBe(true);
    expect(gate.allow('p1', 2999)).toBe(false);
    expect(gate.allow('p2', 2999)).toBe(true);
    expect(gate.allow('p1', 3000)).toBe(true);
    expect(gate.allow('p1', 5999)).toBe(false); // Rejections do not extend the gap.
    expect(gate.allow('p1', 6000)).toBe(true);
  });
  it('allows at most 10 in any rolling minute, including across a minute boundary', () => {
    const gate = new VoiceGate();
    for (let i = 0; i < 10; i++) expect(gate.allow('p1', 30_000 + i * 3000)).toBe(true);
    expect(gate.allow('p1', 60_000)).toBe(false);
    expect(gate.allow('p1', 89_999)).toBe(false);
    expect(gate.allow('p1', 90_000)).toBe(true);
    expect(gate.allow('p1', 93_000)).toBe(true);
  });
  it('restores timestamp-only state after worker hibernation without resetting the gate', () => {
    const before = new VoiceGate();
    for (let i = 0; i < 10; i++) expect(before.allow('p1', i * 3000)).toBe(true);
    const saved = JSON.parse(JSON.stringify({ p1: before.timestamps('p1') })) as Record<string, number[]>;
    const after = new VoiceGate(saved);
    expect(after.allow('p1', 40_000)).toBe(false);
    expect(after.allow('p1', 60_000)).toBe(true);
    const copy = after.timestamps('p1');
    copy.length = 0;
    expect(after.allow('p1', 61_000)).toBe(false);
  });
  it('cannot be reset by another socket using the same player id', () => {
    const gate = new VoiceGate();
    const socketA = { playerId: 'p1' };
    const socketB = { playerId: 'p1' };
    expect(gate.allow(socketA.playerId, 1000)).toBe(true);
    expect(gate.allow(socketB.playerId, 2000)).toBe(false);
    expect(gate.allow(socketB.playerId, 4000)).toBe(true);
  });
});
