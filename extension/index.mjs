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

  // One byte per cell measures distance to the paused detail. Keep no RGB history.
  track(target,start){
    this.target=target;
    this.start=start;
    this.history=[];
    this.interval=.32;
    this.segment=0;
  }

  measure(t,pixels){
    const previous=this.history.at(-1);
    if(previous && t-previous.t<this.interval) return;
    const grid=new Uint8Array(3600);
    for(let c=0;c<3600;c++){
      let sum=0;
      const base=Math.floor(c/80)*5120+(c%80)*16;
      for(let y=base;y<base+5120;y+=1280)
        for(let i=y;i<y+16;i+=4) sum+=difference(pixels,this.target,i);
      grid[c]=Math.round(sum/16);
    }
    this.history.push({t,grid,segment:this.segment});
    if(this.history.length>=1800){
      this.history=this.history.filter((_,i)=>i%2===0);
      this.interval*=2;
    }
  }

  gap(){
    if(this.target) this.segment++;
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
      if(this.target) this.measure(t,pixels);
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
    if(large>320*180*.35 && this.target) this.segment++;
    if(this.target) this.measure(t,pixels);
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

  // Require a persistent approach to the saved detail on both sides of an edit.
  picks(box,cutoff=Infinity){
    const raw=this.find(box);
    if(!this.history || this.history.length<5) return raw;
    const [x,y,w,h]=box,cells=[];
    for(let r=Math.floor(y*45);r<Math.min(45,(y+h)*45);r++)
      for(let c=Math.floor(x*80);c<Math.min(80,(x+w)*80);c++) cells.push(r*80+c);
    const distance=this.history.map(({grid})=>cells.reduce((n,c)=>n+grid[c],0)/cells.length);
    const candidates=[];
    for(let i=2;i+2<distance.length;i++){
      const {t,segment}=this.history[i];
      if(this.history[i-2].segment!==segment || this.history[i+2].segment!==segment) continue;
      const before=Math.min(distance[i-2],distance[i-1]);
      const after=Math.max(distance[i+1],distance[i+2]);
      const gain=before-after;
      if(gain<5) continue;
      // Prefer changes still visible a few seconds later over passing tools.
      let later=after;
      for(let j=i+3;j<distance.length && this.history[j].t<t+4;j++){
        if(this.history[j].segment!==segment) break;
        later=Math.max(later,distance[j]);
      }
      const score=gain/(1+after/14+later/18);
      candidates.push({time:t,start:Math.max(this.start,t-4),end:t+2.5,score});
    }
    // A near-cutoff edit may have only one captured frame before the paused result.
    const last=this.history.at(-1);
    if(cutoff-last.t<=.85 && last.segment===this.history.at(-3).segment){
      const gain=Math.min(distance.at(-3),distance.at(-2))-distance.at(-1);
      if(gain>=12) candidates.push({time:last.t,start:Math.max(this.start,last.t-4),
        end:cutoff,score:gain/(1+distance.at(-1)/14)});
    }
    const chosen=[];
    for(const item of candidates.sort((a,b)=>b.score-a.score || b.time-a.time)){
      if(item.score<Math.max(2,candidates[0].score*.4) || chosen.length===3) break;
      if(!chosen.some(c=>Math.abs(c.time-item.time)<6.5)) chosen.push(item);
    }
    if(raw.length===1 && chosen.length===1 && raw[0].start<=chosen[0].time && raw[0].end>=chosen[0].time) return raw;
    // Preserve the start of a short sequence, e.g. writing before highlighting.
    for(const item of chosen){
      const lead=raw.find(c=>c.start>=item.time-9 && c.start<item.start && c.end>=item.start-3);
      if(lead) item.start=lead.start;
    }
    return chosen.length ? chosen : raw.slice(-3);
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
