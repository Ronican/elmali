export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
 if (channels.length !== 2 || channels[0].length !== channels[1].length || sampleRate !== 44100) throw new Error('INVALID_PCM');
 let peak=0;
 for(const channel of channels)for(const value of channel){if(!Number.isFinite(value))throw new Error('INVALID_PCM');peak=Math.max(peak,Math.abs(value));}
 if(peak<0.00001)throw new Error('SILENT_SAMPLE');
 const length=channels[0].length; const bytes=new ArrayBuffer(44+length*4);const view=new DataView(bytes);
 const text=(offset:number,value:string)=>{for(let i=0;i<value.length;i++)view.setUint8(offset+i,value.charCodeAt(i));};
 text(0,'RIFF');view.setUint32(4,bytes.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,2,true);view.setUint32(24,sampleRate,true);view.setUint32(28,sampleRate*4,true);view.setUint16(32,4,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,length*4,true);
 for(let i=0;i<length;i++)for(let channel=0;channel<2;channel++){
  const raw=channels[channel][i];if(!Number.isFinite(raw))throw new Error('INVALID_PCM');
  // Match the studio's safety curve, independent of monitor volume. Five-ms edge fades avoid clicks.
  const edge=Math.min(1,i/220,(length-1-i)/220);const value=0.8*Math.tanh(3*raw/0.8)*edge;
  view.setInt16(44+(i*2+channel)*2,Math.round(value*32767),true);
 }
 return bytes;
}
