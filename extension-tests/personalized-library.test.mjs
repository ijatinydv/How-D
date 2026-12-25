import test from "node:test";
import assert from "node:assert/strict";
import {lesson,timeline,library,saveRecord,playbackTime,sourceTime} from "../extension/library.mjs";
import {buildPersonalizedLesson} from "../extension/personalized.mjs";

const box=[.12,.18,.16,.14];
function step(row,start,end,rank,extra={}){
  return {rank,clip:{start,end},step:{row,change:"Change "+row,why:"Why "+row,practice:"Try "+row,...extra}};
}
const overlap=[step(1,438,443,2),step(2,441,444,1)];
function savedFrom(plan,title="Personalized"){
  return {
    version:1,title,videoId:plan.videoId,duration:plan.duration,box:plan.box,
    zoom:plan.zoom,rate:plan.rate,repeat:plan.repeat,
    clips:plan.chapters.map(c=>({start:c.start,end:c.end})),
    captions:plan.captionSteps.map(i=>({
      start:plan.chapters[i].start,end:plan.chapters[i].end,text:plan.chapters[i].caption
    })),
    personalized:{kind:"personalized",pauseAfter:[...plan.pauseAfter],captionSteps:[...plan.captionSteps]},
    why:"private why",practice:"private try",goal:"private goal",level:plan.level,frames:["crop"]
  };
}

test("personalized timeline keeps overlapping chapters distinct and repeats each pass",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const record=lesson(savedFrom(plan));
  const track=timeline(record);
  assert.equal(record.personalized.kind,"personalized");
  assert.deepEqual(record.clips,[{start:438,end:443},{start:441,end:444}]);
  assert.equal(track.length,16);
  assert.deepEqual(track.parts.map(p=>[p.chapter,p.pass,p.start,p.end,p.offset]),[
    [0,1,438,443,0],[0,2,438,443,5],[1,1,441,444,10],[1,2,441,444,13]
  ]);
  assert.deepEqual(track.parts.map(p=>p.pauseAfter),[false,true,false,false]);
});

test("adjacent, overlapping and identical intervals stay as separate chapters",()=>{
  const base={version:1,title:"Chapters",videoId:"ZUzMB2T0yC4",duration:60,box,zoom:1.5,rate:1,repeat:1,
    personalized:{kind:"personalized",pauseAfter:[],captionSteps:[0,1]}};
  const adjacent=timeline(lesson({...base,clips:[{start:4,end:6},{start:6,end:8}],
    captions:[{start:4,end:6,text:"A"},{start:6,end:8,text:"B"}]}));
  assert.deepEqual(adjacent.parts.map(p=>[p.chapter,p.start,p.end]),[[0,4,6],[1,6,8]]);
  const overlapping=timeline(lesson({...base,clips:[{start:4,end:8},{start:6,end:9}],
    captions:[{start:4,end:8,text:"A"},{start:6,end:9,text:"B"}]}));
  assert.equal(overlapping.length,7);
  assert.deepEqual(overlapping.parts.map(p=>[p.chapter,p.start,p.end]),[[0,4,8],[1,6,9]]);
  const identical=timeline(lesson({...base,clips:[{start:4,end:8},{start:4,end:8}],
    captions:[{start:4,end:8,text:"A"},{start:4,end:8,text:"B"}]}));
  assert.deepEqual(identical.parts.map(p=>[p.chapter,p.cues[0].text]),[[0,"A"],[1,"B"]]);
});

test("seek, skip and restart keep chapter identity and remaining duration",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const track=timeline(lesson(savedFrom(plan)));
  const mid=track.from(6);
  assert.equal(mid[0].chapter,0);
  assert.equal(mid[0].pass,2);
  assert.equal(mid[0].start,439);
  assert.equal(mid[0].end,443);
  assert.equal(track.length-6,10);
  const skipped=track.from(10);
  assert.equal(skipped[0].chapter,1);
  assert.equal(skipped[0].start,441);
  assert.deepEqual(track.from(0).map(p=>[p.chapter,p.pass]),[[0,1],[0,2],[1,1],[1,2]]);
  assert.deepEqual(track.from(16),[]);
});

test("caption omissions keep zero-based captionSteps aligned after a middle clear",()=>{
  const three=[step(1,10,12,1),step(2,14,16,2),step(3,18,20,3)];
  const plan=buildPersonalizedLesson({
    steps:three.map((item,i)=>i===1?{...item,step:{...item.step,caption:""}}:item),
    level:"advanced",videoId:"ZUzMB2T0yC4",duration:60,box
  });
  const record=lesson(savedFrom(plan));
  assert.deepEqual(record.personalized.captionSteps,[0,2]);
  assert.equal(record.captions.length,2);
  const track=timeline(record);
  assert.equal(track.parts[0].cues[0].text,"Change 1");
  assert.deepEqual(track.parts[1].cues,[]);
  assert.equal(track.parts[2].cues[0].text,"Change 3");
});

test("saved caption-off stores no cue text and still reopens chapters",()=>{
  const plan=buildPersonalizedLesson({
    steps:overlap.map(item=>({...item,step:{...item.step,caption:""}})),
    level:"advanced",videoId:"ZUzMB2T0yC4",duration:500,box
  });
  const record=lesson({...savedFrom(plan),personalized:{kind:"personalized",pauseAfter:[],captionSteps:[]},captions:[]});
  assert.deepEqual(record.captions,[]);
  assert.ok(timeline(record).parts.every(part=>part.cues.length===0));
});

test("v1 round trip omits teaching notes and private input",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const record=lesson(savedFrom(plan));
  const json=JSON.stringify(record);
  for(const secret of ["private","Why 1","Try 1","beginner","crop","goal"])
    assert.equal(json.includes(secret),false);
  assert.deepEqual(Object.keys(record).sort(),
    ["box","captions","clips","duration","personalized","rate","repeat","title","version","videoId","zoom"]);
  const again=lesson(JSON.parse(json));
  assert.deepEqual(again,record);
});

test("legacy overlapping clips still merge and omit the personalized field",()=>{
  const legacy=lesson({version:1,title:"Old",videoId:"1234567890a",duration:60,
    clips:[{start:4,end:8},{start:6,end:9}],box,zoom:2,rate:.5,repeat:1,captions:[]});
  assert.equal("personalized" in legacy,false);
  assert.deepEqual(timeline(legacy).parts.map(p=>[p.start,p.end]),[[4,9]]);
});

test("malformed personalized payloads are rejected",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const valid=savedFrom(plan);
  for(const personalized of [
    {kind:"other",pauseAfter:[0],captionSteps:[0,1]},
    {kind:"personalized",pauseAfter:[1],captionSteps:[0,1]},
    {kind:"personalized",pauseAfter:[0,0],captionSteps:[0,1]},
    {kind:"personalized",pauseAfter:[0],captionSteps:[0,0]},
    {kind:"personalized",pauseAfter:[0],captionSteps:[2]},
    {kind:"personalized",pauseAfter:[0],captionSteps:[0,1],extra:true}
  ]) assert.throws(()=>lesson({...valid,personalized}));
  assert.throws(()=>lesson({...valid,clips:[{start:4,end:6}]}));
  assert.throws(()=>lesson({...valid,captions:[{start:438,end:443,text:"only one"}]}));
});

test("saving with personalized captions off keeps them off on reopen",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const on=saveRecord(savedFrom(plan),true);
  assert.equal(on.captions.length,2);
  const off=saveRecord(savedFrom(plan),false);
  assert.deepEqual(off.captions,[]);
  assert.deepEqual(off.personalized.captionSteps,[]);
  assert.deepEqual(off.personalized.pauseAfter,[0]);
  assert.ok(timeline(off).parts.every(part=>part.cues.length===0));
  const legacy=saveRecord({version:1,title:"Old",videoId:"1234567890a",duration:60,
    clips:[{start:4,end:6}],box,zoom:2,rate:.5,repeat:1,captions:[{start:4,end:6,text:"Watch"}]},false);
  assert.equal(legacy.captions[0].text,"Watch");
});

test("personalized playback time accounts for speed while source chapter times stay original",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const record=lesson(savedFrom(plan));
  const track=timeline(record);
  assert.equal(track.length,16);
  assert.equal(playbackTime(record,track.length),32);
  assert.equal(playbackTime(record,10),20);
  assert.equal(sourceTime(record,20),10);
  assert.equal(record.clips[0].start,438);
  const advanced=lesson(savedFrom(buildPersonalizedLesson({steps:overlap,level:"advanced",videoId:"ZUzMB2T0yC4",duration:500,box})));
  assert.equal(playbackTime(advanced,timeline(advanced).length),8);
  const legacy=lesson({version:1,title:"Old",videoId:"1234567890a",duration:60,
    clips:[{start:4,end:6}],box,zoom:2,rate:.5,repeat:2,captions:[]});
  assert.equal(playbackTime(legacy,timeline(legacy).length),4);
});

test("paused save, listing, unavailable storage and remove stay compatible",()=>{
  const map=new Map();
  const store={get length(){return map.size;},key:i=>[...map.keys()][i],
    getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const db=library(store);
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId:"ZUzMB2T0yC4",duration:500,box});
  const key=db.save(savedFrom(plan,"Paused save"));
  const listed=db.list()[0];
  const track=timeline(listed.data);
  assert.equal(track.length,16);
  assert.equal(track.parts.length,4);
  assert.equal(JSON.stringify(listed.data).includes("Why"),false);
  db.remove(key);
  assert.equal(db.list().length,0);
  const broken=library({get length(){return 1;},key:()=>"howd.lesson.v1.bad",
    getItem:()=>"{",setItem(){throw Error("quota");},removeItem(){}});
  assert.equal(broken.list()[0].data,null);
  assert.throws(()=>broken.save(savedFrom(plan)));
});
