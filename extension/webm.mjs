// Single-track VP8 WebM. Millisecond ticks, one cluster per keyframe.
// Each block is a separate Blob part so long clips don't need a second flat buffer.
const bytes=(...values)=>Uint8Array.of(...values);
function uint(value){
  const out=[];
  do{out.unshift(value%256);value=Math.floor(value/256);}while(value);
  return bytes(...out);
}
function element(id,...parts){
  const body=new Blob(parts);
  let marker=128;
  while(body.size>=marker-1) marker*=128;
  return new Blob([uint(id),uint(marker+body.size),body]);
}

export function webm(width,height){
  const header=element(0x1a45dfa3,element(0x4282,"webm"),element(0x4287,bytes(2)),element(0x4285,bytes(2)));
  const track=element(0xae,element(0xd7,bytes(1)),element(0x73c5,bytes(1)),element(0x83,bytes(1)),
    element(0x86,"V_VP8"),element(0xe0,element(0xb0,uint(width)),element(0xba,uint(height))));
  const clusters=[];
  let base=0,blocks=[];
  function flush(){
    if(blocks.length) clusters.push(element(0x1f43b675,element(0xe7,uint(base)),...blocks));
    blocks=[];
  }
  return {
    add(chunk){
      const time=Math.round(chunk.timestamp/1000);
      const key=chunk.type==="key";
      if(key){flush();base=time;}
      const offset=time-base;
      const data=new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      blocks.push(element(0xa3,bytes(0x81,offset>>8,offset,key?128:0),data));
    },
    finish(duration){
      flush();
      if(!clusters.length) throw Error("Empty video");
      const time=new DataView(new ArrayBuffer(8));
      time.setFloat64(0,duration);
      const info=element(0x1549a966,element(0x2ad7b1,uint(1000000)),element(0x4489,time),
        element(0x4d80,"HOWD"),element(0x5741,"HOWD"));
      return new Blob([header,element(0x18538067,info,element(0x1654ae6b,track),...clusters)],{type:"video/webm"});
    }
  };
}
