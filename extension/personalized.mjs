const ZOOMS=[1,1.5,2,3];
const PROFILES={
  beginner:{rate:.5,zoom:2,repeat:2},
  advanced:{rate:1,zoom:1.5,repeat:1}
};

function finite(n){return Number.isFinite(n);}
function text(value,max=320){
  return typeof value==="string" && value.trim() && value.length<=max;
}
function region(box){
  return Array.isArray(box) && box.length===4 && box.every(n=>finite(n) && n>=0 && n<=1) &&
    box[2]>0 && box[3]>0 && box[0]+box[2]<=1.000001 && box[1]+box[3]<=1.000001;
}
function fitZoom(preset,box){
  const limit=Math.min(1/box[2],1/box[3])+1e-9;
  return ZOOMS.filter(z=>z<=preset && z<=limit).at(-1) || 1;
}

export function buildPersonalizedLesson({steps,level,videoId,duration,box}={}){
  const profile=PROFILES[level];
  if(!profile || typeof videoId!=="string" || !videoId || !finite(duration) || duration<=0 || duration>86400)
    return null;
  if(!region(box) || !Array.isArray(steps) || steps.length<1 || steps.length>3) return null;
  const chapters=[];
  for(const item of steps){
    const start=item?.clip?.start,end=item?.clip?.end,step=item?.step,rank=item?.rank;
    if(!finite(start) || !finite(end) || start<0 || !(start<end) || end>duration+.001) return null;
    if(!Number.isInteger(rank) || rank<1 || rank>3 || !Number.isInteger(step?.row) || step.row<1) return null;
    if(!text(step.change) || !text(step.why) || !text(step.practice)) return null;
    if("caption" in step && (typeof step.caption!=="string" || step.caption.length>320)) return null;
    const caption=(step.caption??step.change).trim();
    chapters.push({
      index:chapters.length,row:step.row,rank,start,end,caption,
      change:step.change,why:step.why,practice:step.practice
    });
  }
  chapters.sort((a,b)=>a.start-b.start || a.rank-b.rank || a.row-b.row);
  chapters.forEach((chapter,index)=>{chapter.index=index;});
  const last=chapters.length-1;
  const pauseAfter=chapters.flatMap((chapter,index)=>{
    if(index===last) return [];
    if(level==="beginner") return [index];
    return chapter.rank===1 ? [index] : [];
  });
  const zoom=fitZoom(profile.zoom,box);
  const parts=[];
  let offset=0;
  for(const chapter of chapters){
    for(let pass=1;pass<=profile.repeat;pass++){
      const cues=chapter.caption ? [{start:chapter.start,end:chapter.end,text:chapter.caption}] : [];
      parts.push({
        start:chapter.start,end:chapter.end,chapter:chapter.index,pass,repeat:profile.repeat,
        rank:chapter.rank,row:chapter.row,number:chapter.index+1,total:chapters.length,
        pauseAfter:pass===profile.repeat && pauseAfter.includes(chapter.index),
        offset,cues
      });
      offset+=chapter.end-chapter.start;
    }
  }
  return {
    kind:"personalized",level,videoId,duration,box:[...box],
    rate:profile.rate,zoom,repeat:profile.repeat,
    chapters,parts,pauseAfter,
    captionSteps:chapters.filter(c=>c.caption).map(c=>c.index),
    sourceLength:offset,playbackLength:offset/profile.rate
  };
}

export function lessonFromPlan(plan,title){
  return {
    version:1,title,videoId:plan.videoId,duration:plan.duration,box:plan.box,
    zoom:plan.zoom,rate:plan.rate,repeat:plan.repeat,
    clips:plan.chapters.map(({start,end})=>({start,end})),
    captions:plan.captionSteps.map(i=>({
      start:plan.chapters[i].start,end:plan.chapters[i].end,text:plan.chapters[i].caption
    })),
    personalized:{kind:"personalized",pauseAfter:[...plan.pauseAfter],captionSteps:[...plan.captionSteps]}
  };
}

export function planSummary(plan){
  const steps=plan.chapters.length;
  const passes=plan.repeat===1?"1 pass":plan.repeat+" passes";
  const lines=[
    steps+(steps===1?" step":" steps")+" · "+plan.rate+"× speed · "+plan.zoom+"× zoom · "+passes,
  ];
  const extras=[];
  if(plan.captionSteps.length) extras.push("Captions on");
  extras.push(plan.pauseAfter.length?"Practice between steps":"Practice at the end");
  lines.push(extras.join(" · "));
  lines.push("About "+plan.playbackLength.toFixed(0)+"s playback excluding pauses");
  return lines;
}
