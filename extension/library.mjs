import {planLesson} from "./practice.mjs";

const prefix="howd.lesson.v1.";
function check(ok){
  if(!ok) throw Error("Invalid tutorial");
}
export function lesson(data){
  const {version,title,videoId,duration,clips,box,captions,zoom,rate,repeat}=data;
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
  return {version,title:title.trim(),videoId,duration,box:[...box],zoom,rate,repeat,
    clips:clips.map(interval),captions:captions.map(c=>{
      check(typeof c.text==="string" && c.text.length<=320);
      return {...interval(c),text:c.text};
    })};
}

export function timeline(data){
  let length=0;
  const parts=planLesson(data.clips,data.repeat,data.captions).map(clip=>{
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
