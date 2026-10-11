import { describe, expect, it } from 'vitest';
import { AudioBridge, type ValidationIdentity } from '../src/audio/bridge.ts';

const identity: ValidationIdentity = {
  codeHash: 'a'.repeat(64), engineVersion: 'strudel-1.2.6/webaudio-1.3.0',
  sampleManifestVersion: 'samples-v1', runtimeEpoch: 0,
};

describe('audio trusted bridge', () => {
  it.each([
    { runtimeEpoch: 1 }, { requestId: 'unknown' }, { type: 'applied' },
    { codeHash: 'b'.repeat(64) }, { engineVersion: 'other' },
    { sampleManifestVersion: 'other' }, { state: 'invented' }, { extra: 'payload' },
  ])('rejects unassigned, stale or malformed response %j', (changes) => {
    const port = {};
    const bridge = new AudioBridge(port);
    bridge.expect('r1', identity, 'transportState');
    expect(bridge.receive(port, { ...identity, requestId: 'r1', type: 'transportState', state: 'playing', ...changes })).toBe(false);
    expect(bridge.state).toBe('stopped');
    expect(bridge.pending.has('r1')).toBe(true);
  });

  it('rejects forged success from an eval port even with matching identity', () => {
    const bridge = new AudioBridge({});
    bridge.expect('r1', identity, 'validationResult');
    expect(bridge.receive({}, { ...identity, requestId: 'r1', type: 'validationResult' })).toBe(false);
  });

  it('accepts one response only from the assigned trusted port', () => {
    const port = {};
    const bridge = new AudioBridge(port);
    bridge.expect('r1', identity, 'transportState');
    const message = { ...identity, requestId: 'r1', type: 'transportState', state: 'playing' };
    expect(bridge.receive(port, message)).toBe(true);
    expect(bridge.state).toBe('playing');
    expect(bridge.receive(port, message)).toBe(false);
  });

  it('Stop clears playing, queued and pending state and invalidates late results', () => {
    const port = {};
    const bridge = new AudioBridge(port);
    bridge.state = 'queued';
    bridge.active = identity;
    bridge.queued = identity;
    bridge.expect('r1', identity, 'applied');
    bridge.stop();
    expect(bridge.state).toBe('stopped');
    expect(bridge.active).toBeNull();
    expect(bridge.queued).toBeNull();
    expect(bridge.pending.size).toBe(0);
    expect(bridge.runtimeEpoch).toBe(1);
    expect(bridge.receive(port, { ...identity, requestId: 'r1', type: 'applied' })).toBe(false);
    bridge.stop();
    expect(bridge.state).toBe('stopped');
  });
});
