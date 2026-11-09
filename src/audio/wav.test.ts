import { expect, it } from 'vitest';
import { encodeWav } from './wav';
it('rejects silent or nonfinite exports rather than saving an empty sample',()=>{
 expect(()=>encodeWav([new Float32Array(1000),new Float32Array(1000)],44100)).toThrow('SILENT_SAMPLE');
 const invalid=new Float32Array(1000).fill(NaN);expect(()=>encodeWav([invalid,invalid],44100)).toThrow('INVALID_PCM');
});
it('encodes stereo PCM with bounded output and click-free endpoints',()=>{
 const left=new Float32Array(1000).fill(0.2);const right=new Float32Array(1000).fill(-0.1);
 const view=new DataView(encodeWav([left,right],44100));
 expect(view.getUint32(40,true)).toBe(4000);expect(view.getInt16(44,true)).toBe(0);expect(view.getInt16(44+999*4,true)).toBe(0);
 expect(view.getInt16(44+500*4,true)).toBeGreaterThan(0);expect(view.getInt16(46+500*4,true)).toBeLessThan(0);
});
