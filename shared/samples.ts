export const sampleKinds = { percussion: 'Perküsyon', bass: 'Bas', melody: 'Melodi', atmosphere: 'Atmosfer' } as const;
export type SampleKind = keyof typeof sampleKinds;
export interface LibrarySample {
  bpm?: number; bars?: number; hasAudio?: boolean; waveform?: number[];
  id: string; name: string; kind: SampleKind; projectId: string; code: string; codeHash: string;
  durationSeconds: number; engineVersion: string; sampleManifestVersion: string; createdAt: string;
}
export interface SaveSample { bpm?: number; bars?: number; audioBase64?: string; commandId: string; projectId: string; expectedDraftVersion: number; name: string; kind: SampleKind; durationSeconds: number }
export function samplePrompt(prompt: string, kind: SampleKind, bpm: number, seconds: number) {
  return `Sample atölyesi: yalnız ${sampleKinds[kind]} katmanı üret. ${bpm} BPM, yaklaşık ${seconds} saniyelik ölçüye hizalı döngü. Vokal ve diğer enstrüman katmanlarını ekleme. Başlangıca müzikal olarak dönen, küçük varyasyonlu bir motif oluştur. Kullanıcının ses tarifi: ${prompt}`;
}
