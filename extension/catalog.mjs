export function readyIndex(catalog,id,duration){
  const data=catalog[id];
  if(!data || !Number.isFinite(duration) || Math.abs(duration-data.durationMs/1000)>1) return;
  const [x,y,w,h]=data.canvas;
  return data.events.map(([start,end,cells])=>{
    const mapped=new Set();
    for(const cell of cells){
      const left=x*80+(cell%80)*w, top=y*45+Math.floor(cell/80)*h;
      for(let row=Math.floor(top);row<Math.ceil(top+h-1e-8);row++)
        for(let col=Math.floor(left);col<Math.ceil(left+w-1e-8);col++) mapped.add(row*80+col);
    }
    return {time:start/1000,end:end/1000,cells:Uint16Array.from(mapped)};
  });
}
