// Source time in seconds. Keep two transient RGB buffers and sparse cell IDs only.
export function selection(a,b){
  return [0,1].reduce((rect,i)=>{
    const width=Math.max(.045,Math.abs(a[i]-b[i]));
    rect[i]=Math.min(1-width,Math.max(0,(a[i]+b[i]-width)/2));
    rect[i+2]=width;
    return rect;
  },[]);
}

function difference(a,b,i){
  return Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
}

export class Index {
  events=[];
  last=-1;
  observed=0;
  samples=0;
  stable=new Uint8Array(320*180);
  counts=new Uint8Array(80*45);

  gap(){
    this.base=this.previous=null;
    this.stable.fill(0);
    this.last=-1;
  }

  add(t,pixels){
    if(t===this.last) return;
    if(this.last<0 || t<this.last || t-this.last>1){
      this.gap();
      this.base=pixels.slice();
      this.previous=pixels;
      this.last=t;
      this.times=[t];
      return;
    }
    this.observed+=t-this.last;
    this.last=t;
    this.samples++;
    this.times.push(t);
    if(this.times.length>3) this.times.shift();
    this.counts.fill(0);
    let large=0;
    for(let n=0;n<320*180;n++){
      const i=n*4;
      if(difference(pixels,this.previous,i)>45) large++;
      if(difference(pixels,this.base,i)<24){
        this.stable[n]=0;
        continue;
      }
      if(difference(pixels,this.previous,i)>18) this.stable[n]=0;
      if(++this.stable[n]<3) continue;
      this.stable[n]=0;
      this.base[i]=pixels[i];
      this.base[i+1]=pixels[i+1];
      this.base[i+2]=pixels[i+2];
      this.counts[Math.floor(n/1280)*80+((n%320)>>2)]++;
    }
    this.previous=pixels;
    if(large>320*180*.35){
      this.base=pixels.slice();
      this.stable.fill(0);
      return;
    }
    const cells=[];
    for(let c=0;c<this.counts.length;c++) if(this.counts[c]>=2) cells.push(c);
    if(cells.length && cells.length<1260){
      this.events.push({time:this.times[0],cells:Uint16Array.from(cells)});
    }
  }

  find([x,y,w,h]){
    const hits=this.events.filter(event=>event.cells.some(c=>{
      const col=c%80,row=Math.floor(c/80);
      return col+1>x*80 && col<(x+w)*80 && row+1>y*45 && row<(y+h)*45;
    })).sort((a,b)=>a.time-b.time);
    const clips=[];
    for(const {time,end=time} of hits){
      const last=clips.at(-1);
      if(last && time-1<=last.end) last.end=Math.max(last.end,end+.85);
      else clips.push({time,start:Math.max(0,time-1),end:end+.85});
    }
    return clips;
  }
}
