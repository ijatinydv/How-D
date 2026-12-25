import {planLesson} from "./practice.mjs";

const prefix="howd.lesson.v1.";
function check(ok){
  if(!ok) throw Error("Invalid tutorial");
}
function indexes(list,max,allowLast){
  check(Array.isArray(list) && list.length<=3);
  const seen=new Set();
  return list.map(n=>{
    check(Number.isInteger(n) && n>=0 && n<max && (allowLast || n<max-1) && !seen.has(n));
    seen.add(n);
    return n;
  });
}

export function lesson(data){
  const {version,title,videoId,duration,clips,box,captions,zoom,rate,repeat,personalized}=data;
  check(version===1 && typeof title==="string" && title.trim() && title.length<=100);
  check(typeof videoId==="string" && /^[\w-]{11}$/.test(videoId));
  check(Number.isFinite(duration) && duration>0 && duration<=86400);
  check([1,1.5,2,3].includes(zoom) && [0,.25,.5,.75,1].includes(rate) && [1,2,3].includes(repeat));
  check(Array.isArray(box) && box.length===4 && box.every(n=>Number.isFinite(n) && n>=0 && n<=1));
  check(box[2]>0 && box[3]>0 && box[0]+box[2]<=1.000001 && box[1]+box[3]<=1.000001);
  check(Array.isArray(clips) && clips.length && clips.length<=1000);
  check(Array.isArray(captions) && captions.length<=3);
  function interval({start,end}){
    check(Number.isFinite(start) && Number.isFinite(end) && start>=0 && start<end && end<=duration+.001);
    return {start,end};
  }
  const record={version,title:title.trim(),videoId,duration,box:[...box],zoom,rate,repeat,
    clips:clips.map(interval),captions:captions.map(c=>{
      check(typeof c.text==="string" && c.text.length<=320);
      return {...interval(c),text:c.text};
    })};
  if(personalized==null) return record;
  check(personalized && typeof personalized==="object" && !Array.isArray(personalized));
  check(Object.keys(personalized).sort().join()==="captionSteps,kind,pauseAfter");
  check(personalized.kind==="personalized");
  check(record.clips.length>=1 && record.clips.length<=3);
  for(let i=1;i<record.clips.length;i++) check(record.clips[i].start>=record.clips[i-1].start);
  const pauseAfter=indexes(personalized.pauseAfter,record.clips.length,false);
  const captionSteps=indexes(personalized.captionSteps,record.clips.length,true);
  check(record.captions.length===captionSteps.length);
  captionSteps.forEach((chapter,i)=>{
    const clip=record.clips[chapter],cue=record.captions[i];
    check(cue.start===clip.start && cue.end===clip.end && cue.text.trim());
  });
  record.personalized={kind:"personalized",pauseAfter,captionSteps};
  return record;
}

export function saveRecord(data,captionsOn=true){
  const record=lesson(data);
  if(!record.personalized || captionsOn) return record;
  return lesson({...record,captions:[],personalized:{...record.personalized,captionSteps:[]}});
}

export function playbackTime(record,sourceSeconds){
  const rate=record?.personalized && record.rate>0 ? record.rate : 1;
  return sourceSeconds/rate;
}

export function sourceTime(record,shownSeconds){
  const rate=record?.personalized && record.rate>0 ? record.rate : 1;
  return shownSeconds*rate;
}

function partsFrom(data){
  if(!data.personalized) return planLesson(data.clips,data.repeat,data.captions);
  const {captionSteps,pauseAfter}=data.personalized;
  const cues=new Map(captionSteps.map((chapter,i)=>[chapter,data.captions[i]]));
  return data.clips.flatMap((clip,chapter)=>Array.from({length:data.repeat},(_,pass)=>{
    const cue=cues.get(chapter);
    return {start:clip.start,end:clip.end,chapter,pass:pass+1,repeat:data.repeat,
      number:chapter+1,total:data.clips.length,
      pauseAfter:pass+1===data.repeat && pauseAfter.includes(chapter),
      cues:cue?[{start:clip.start,end:clip.end,text:cue.text.trim().slice(0,320)}]:[]};
  }));
}

export function timeline(data){
  let length=0;
  const parts=partsFrom(data).map(clip=>{
    const offset=length;
    length+=clip.end-clip.start;
    return {...clip,offset};
  });
  function from(time){
    if(!Number.isFinite(time) || time<0 || time>=length) return [];
    const index=parts.findLastIndex(c=>c.offset<=time);
    const rest=parts.slice(index);
    const first=rest[0];
    rest[0]={...first,start:first.start+(time-first.offset),offset:time};
    return rest;
  }
  return {parts,length,from};
}

export function library(store){
  return {
    save(data){
      const record=lesson(data);
      const key=prefix+crypto.randomUUID();
      store.setItem(key,JSON.stringify(record));
      return key;
    },
    list(){
      const entries=[];
      for(let i=0;i<store.length;i++){
        const key=store.key(i);
        if(!key?.startsWith(prefix)) continue;
        try{entries.push({key,data:lesson(JSON.parse(store.getItem(key)))});}
        catch{entries.push({key,data:null});}
      }
      return entries;
    },
    remove(key){
      check(key.startsWith(prefix));
      store.removeItem(key);
    }
  };
}
