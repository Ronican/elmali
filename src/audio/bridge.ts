export type ValidationIdentity = {
  codeHash: string;
  engineVersion: string;
  sampleManifestVersion: string;
  runtimeEpoch: number;
};
export function copyIdentity(value: ValidationIdentity): ValidationIdentity {
  const { codeHash, engineVersion, sampleManifestVersion, runtimeEpoch } = value;
  return { codeHash, engineVersion, sampleManifestVersion, runtimeEpoch };
}

export type { TransportState } from '../../shared/types.ts';
import type { TransportState } from '../../shared/types.ts';
export type AudioReply = ValidationIdentity & {
  requestId: string;
  type: 'validationResult' | 'transportState' | 'applied' | 'runtimeError' | 'renderResult';
  state?: TransportState;
};

export class AudioBridge {
  runtimeEpoch = 0;
  state: TransportState = 'stopped';
  active: ValidationIdentity | null = null;
  queued: ValidationIdentity | null = null;
  pending = new Map<string, { identity: ValidationIdentity; type: AudioReply['type'] }>();

  constructor(private readonly port: object) {}

  expect(requestId: string, identity: ValidationIdentity, type: AudioReply['type']) {
    this.pending.set(requestId, { identity: copyIdentity(identity), type });
  }

  receive(source: object, message: unknown): boolean {
    if (source !== this.port || !message || typeof message !== 'object') return false;
    const data = message as Record<string, unknown>;
    const allowed = ['requestId', 'type', 'runtimeEpoch', 'codeHash', 'engineVersion', 'sampleManifestVersion', 'state'];
    if (Object.keys(data).some((key) => !allowed.includes(key))) return false;
    if (typeof data.requestId !== 'string') return false;
    const assigned = this.pending.get(data.requestId);
    if (!assigned || data.type !== assigned.type || data.runtimeEpoch !== this.runtimeEpoch) return false;
    for (const key of ['codeHash', 'engineVersion', 'sampleManifestVersion', 'runtimeEpoch'] as const) {
      if (data[key] !== assigned.identity[key]) return false;
    }
    const states: TransportState[] = ['stopped', 'preparing', 'playing', 'queued', 'previewing', 'error'];
    if (data.type === 'transportState' && !states.includes(data.state as TransportState)) return false;
    if (data.type !== 'transportState' && data.state !== undefined) return false;
    this.pending.delete(data.requestId);
    if (data.type === 'transportState') this.state = data.state as TransportState;
    return true;
  }

  stop() {
    this.runtimeEpoch++;
    this.state = 'stopped';
    this.active = null;
    this.queued = null;
    this.pending.clear();
  }
}
