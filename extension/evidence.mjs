// Ordinary frame sampling only. Relevance and explanations come from the hosted model.
export class Samples {
  frames=[];
  bytes=0;
  interval=.6;
  clear(){
    this.frames=[];
    this.bytes=0;
    this.interval=.6;
  }
  add(time,encode){
    if(time-(this.frames.at(-1)?.time ?? -Infinity)<this.interval) return;
    const data=encode();
    if(!data || data.length>300000) return;
    this.frames.push({time,data});
    this.bytes+=data.length*2;
    // Thin evenly instead of dropping the start of a long tutorial.
    if(this.frames.length>900 || this.bytes>16*1024*1024){
      this.frames=this.frames.filter((_,i)=>i%2===0);
      this.interval*=2;
      this.bytes=this.frames.reduce((n,f)=>n+2*f.data.length,0);
    }
  }
}

export function comparisons(frames,events,clips,[x,y,w,h]){
  const windows=[];
  let i=0,j=0;
  const ordered=[...events].sort((a,b)=>a.time-b.time);
  const enabled=clips.filter(c=>c.enabled);
  for(const event of ordered){
    const t=event.time;
    while(i<enabled.length && enabled[i].end<=t) i++;
    const clip=enabled[i];
    if(!clip) break;
    if(t<clip.start) continue;
    let inside=0;
    for(const cell of event.cells){
      const a=cell%80,b=Math.floor(cell/80);
      if(a+1>x*80 && a<(x+w)*80 && b+1>y*45 && b<(y+h)*45) inside++;
    }
    if(!inside) continue;
    while(j<frames.length && frames[j].time<t) j++;
    let left=j-1,right=j;
    if(left<0 || !frames[right]) continue;
    while(left>0 && frames[left-1].time>=Math.max(clip.start,t-1.6)) left--;
    // Give an in-progress edit time to settle before showing the result.
    // Never bridge a sampling outage or reach into an excluded clip.
    if(frames[right].time-t>2.1 || t-frames[left].time>2.1) continue;
    while(frames[right+1]?.time<=Math.min(clip.end,t+4.8) &&
          frames[right+1].time-frames[right].time<=1.5) right++;
    const before=frames[left],after=frames[right];
    if(before.time<clip.start || after.time>clip.end || after.time-before.time>6.5) continue;
    if(before.time<t-2.1) continue;
    windows.push({before,after,start:Math.min(before.time,Math.max(clip.start,t-1.6)),end:Math.max(after.time,Math.min(clip.end,t+1.6)),
      time:t,focus:inside/Math.sqrt(event.cells.length)});
  }
  const chosen=[];
  // Cover the timeline even when many windows have identical overlap.
  const best=new Map();
  const span=windows.length ? windows.at(-1).time-windows[0].time : 0;
  windows.sort((a,b)=>b.focus-a.focus);
  const first=windows.reduce((t,row)=>Math.min(t,row.time),Infinity);
  for(const row of windows){
    const bin=span ? Math.min(5,Math.floor(6*(row.time-first)/span)) : 0;
    if(!best.has(bin)) best.set(bin,row);
  }
  for(const row of [...best.values(),...windows]){
    if(chosen.every(c=>Math.abs(c.time-row.time)>2.5)) chosen.push(row);
    if(chosen.length===6) break;
  }
  return chosen.sort((a,b)=>a.start-b.start);
}

export function captureSample(samples,time,source,[x,y,w,h]){
  samples.add(time,()=>{
    const canvas=document.createElement("canvas");
    canvas.width=480;
    canvas.height=Math.max(1,Math.min(720,Math.round(480*h*source.videoHeight/(w*source.videoWidth))));
    canvas.getContext("2d").drawImage(source,x*source.videoWidth,y*source.videoHeight,
      w*source.videoWidth,h*source.videoHeight,0,0,canvas.width,canvas.height);
    return canvas.toDataURL("image/jpeg",.78);
  });
}

export async function sheet(rows,[x,y,w,h]){
  const canvas=document.createElement("canvas");
  canvas.width=384;
  canvas.height=144*rows.length;
  const ctx=canvas.getContext("2d");
  for(const [i,row] of rows.entries()){
    for(const [col,frame] of [row.before,row.after].entries()){
      const image=new Image();
      image.src=frame.data;
      await image.decode();
      const W=image.width,H=image.height;
      const width=Math.min(W,Math.max(w*W*1.4,h*H*1.4*4/3,W*.21));
      const height=Math.min(H,width*.75);
      const left=Math.max(0,Math.min(W-width,(x+w/2)*W-width/2));
      const top=Math.max(0,Math.min(H-height,(y+h/2)*H-height/2));
      ctx.drawImage(image,left,top,width,height,col*192,i*144,192,144);
    }
  }
  return canvas;
}

export function rgb(canvas){
  const bytes=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
  const chunks=[];
  for(let i=0;i<bytes.length;i+=4) chunks.push(String.fromCharCode(bytes[i],bytes[i+1],bytes[i+2]));
  return btoa(chunks.join(""));
}
