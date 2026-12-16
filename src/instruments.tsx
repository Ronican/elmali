import manifest from './audio/manifest.ts';
const labels: Record<string, string> = {
  elmali_kick: 'Kick', elmali_closed_hat: 'Kapalı hi-hat', elmali_open_hat: 'Açık hi-hat',
  elmali_clap: 'Clap', elmali_snare: 'Snare / trampet', elmali_shaker: 'Shaker',
  elmali_conga: 'Conga / konga', elmali_bongo: 'Bongo', elmali_tom: 'Tom',
};
export function Instruments() {
  return <details className="knowledge"><summary>Ses paleti · {manifest.samples.length} vurmalı ses</summary>
    <p>Komutunuzda bu sesleri isteyebilirsiniz. Davul makinesi için sentezlenmiş yerel sample’lar; akustik kayıt değildir.</p>
    <ul>{manifest.samples.map(sample => <li key={sample.name}>{labels[sample.name] ?? sample.name} · <code>{sample.name}</code></li>)}</ul>
    <p>Ayrıca sine, triangle, square, sawtooth, supersaw, sbd (analog sub kick) ve white/pink/brown gürültü synth sesleri ile filtre zarfı, HPF/BPF, FM, vibrato ve pitch zarfı kontrolleri var. Piyano, gitar ve yaylı kayıtları henüz yok.</p>
  </details>;
}
