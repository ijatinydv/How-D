// Only source timestamps may drive playback. Keep cues shorter than merged clips.
export function planLesson(items,repeat=1,captions=[]){
  if(![1,2,3].includes(repeat)) throw RangeError("Invalid repeat count");
  const segments=[];
  for(const {start,end} of items.filter(c=>c.enabled!==false).sort((a,b)=>a.start-b.start)){
    if(!Number.isFinite(start) || !Number.isFinite(end) || start<0 || end<=start) continue;
    const previous=segments.at(-1);
    if(previous && previous.end>=start) previous.end=Math.max(previous.end,end);
    else segments.push({start,end});
  }
  return segments.flatMap(({start,end},index)=>{
    const cues=captions.filter(c=>c.start<end && c.end>start && c.text.trim())
      .map(c=>({start:Math.max(start,c.start),end:Math.min(end,c.end),text:c.text.trim().slice(0,320)}));
    return Array.from({length:repeat},(_,pass)=>({start,end,cues,number:index+1,total:segments.length,pass:pass+1,repeat}));
  });
}
