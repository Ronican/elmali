declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor { port: MessagePort }
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

class SignalMeter extends AudioWorkletProcessor {
  peak = 0;
  sumSquares = 0;
  clippedSamples = 0;
  sampleCount = 0;
  frames = 0;
  start = 0;
  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    const channels = inputs[0];
    if (!channels?.length) return true;
    if (!this.frames) this.start = currentFrame / sampleRate;
    for (let channel = 0; channel < channels.length; channel++) {
      const input = channels[channel];
      outputs[0][channel]?.set(input);
      for (const value of input) {
        this.peak = Math.max(this.peak, Math.abs(value));
        this.sumSquares += value * value;
        if (Math.abs(value) >= 0.98) this.clippedSamples++;
      }
      this.sampleCount += input.length;
    }
    this.frames += channels[0].length;
    if (this.frames >= sampleRate / 10) {
      this.port.postMessage({ peak: this.peak, sumSquares: this.sumSquares, clippedSamples: this.clippedSamples, sampleCount: this.sampleCount, windowStart: this.start, windowEnd: (currentFrame + channels[0].length) / sampleRate, measuredSeconds: this.frames / sampleRate });
      this.peak = this.sumSquares = this.clippedSamples = this.sampleCount = this.frames = 0;
    }
    return true;
  }
}
registerProcessor('elmali-signal-meter', SignalMeter);
