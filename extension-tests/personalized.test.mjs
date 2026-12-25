import test from "node:test";
import assert from "node:assert/strict";
import {planLesson} from "../extension/practice.mjs";
import {buildPersonalizedLesson} from "../extension/personalized.mjs";

const box=[.12,.18,.16,.14];
const duration=500;
const videoId="ZUzMB2T0yC4";

function step(row,start,end,rank,extra={}){
  return {
    rank,
    clip:{start,end},
    step:{row,change:extra.change||("Change "+row),why:extra.why||("Why "+row),
      practice:extra.practice||("Try "+row),...("caption" in extra?{caption:extra.caption}:{})}
  };
}

const overlap=[
  step(1,438,443,2,{change:"First lash",why:"Build the root",practice:"Draw slowly"}),
  step(2,441,444,1,{change:"Fuller lash",why:"Keep lines separate",practice:"Compare spacing"})
];

function freeze(value){
  if(value && typeof value==="object"){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

test("beginner overlap fixture plays 1A 1B 2A 2B with a hold after the first chapter",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId,duration,box});
  assert.equal(plan.rate,.5);
  assert.equal(plan.zoom,2);
  assert.equal(plan.repeat,2);
  assert.deepEqual(plan.parts.map(p=>[p.chapter,p.pass,p.start,p.end]),[
    [0,1,438,443],[0,2,438,443],[1,1,441,444],[1,2,441,444]
  ]);
  assert.equal(plan.sourceLength,16);
  assert.equal(plan.playbackLength,32);
  assert.deepEqual(plan.pauseAfter,[0]);
  assert.deepEqual(plan.parts.map(p=>p.pauseAfter),[false,true,false,false]);
  assert.equal(plan.parts[0].offset,0);
  assert.equal(plan.parts[1].offset,5);
  assert.equal(plan.parts[2].offset,10);
  assert.equal(plan.parts[3].offset,13);
});

test("advanced overlap fixture plays once and skips a mid hold when the top pick is last",()=>{
  const plan=buildPersonalizedLesson({steps:overlap,level:"advanced",videoId,duration,box});
  assert.equal(plan.rate,1);
  assert.equal(plan.zoom,1.5);
  assert.equal(plan.repeat,1);
  assert.deepEqual(plan.parts.map(p=>[p.chapter,p.pass,p.start,p.end]),[
    [0,1,438,443],[1,1,441,444]
  ]);
  assert.equal(plan.sourceLength,8);
  assert.equal(plan.playbackLength,8);
  assert.deepEqual(plan.pauseAfter,[]);
});

test("advanced pauses after the rank-1 chapter only when another step follows",()=>{
  const firstBest=[
    step(1,438,443,1),
    step(2,441,444,2)
  ];
  const plan=buildPersonalizedLesson({steps:firstBest,level:"advanced",videoId,duration,box});
  assert.deepEqual(plan.pauseAfter,[0]);
  assert.equal(plan.parts[0].pauseAfter,true);
  assert.equal(plan.parts[1].pauseAfter,false);
});

test("single-step lessons have no mid-lesson pause",()=>{
  const one=[step(1,10,14,1)];
  for(const level of ["beginner","advanced"]){
    const plan=buildPersonalizedLesson({steps:one,level,videoId,duration,box});
    assert.deepEqual(plan.pauseAfter,[]);
    assert.equal(plan.chapters.length,1);
    assert.equal(plan.parts.length,level==="beginner"?2:1);
  }
});

test("edited captions are kept and a cleared caption stays empty",()=>{
  const edited=[
    step(1,438,443,2,{caption:"  Watch the root  "}),
    step(2,441,444,1,{caption:"   "})
  ];
  const plan=buildPersonalizedLesson({steps:edited,level:"beginner",videoId,duration,box});
  assert.equal(plan.chapters[0].caption,"Watch the root");
  assert.equal(plan.chapters[1].caption,"");
  assert.deepEqual(plan.captionSteps,[0]);
  assert.deepEqual(plan.parts[0].cues,[{start:438,end:443,text:"Watch the root"}]);
  assert.deepEqual(plan.parts[2].cues,[]);
});

test("missing caption uses the generated change and all-cleared captions omit the claim",()=>{
  const generated=buildPersonalizedLesson({steps:overlap,level:"advanced",videoId,duration,box});
  assert.equal(generated.chapters[0].caption,"First lash");
  assert.deepEqual(generated.captionSteps,[0,1]);
  const cleared=buildPersonalizedLesson({
    steps:overlap.map(item=>({...item,step:{...item.step,caption:""}})),
    level:"beginner",videoId,duration,box
  });
  assert.deepEqual(cleared.captionSteps,[]);
  assert.ok(cleared.parts.every(part=>part.cues.length===0));
});

test("large selections drop zoom until the full region stays visible",()=>{
  const wide=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId,duration,box:[.1,.1,.8,.2]});
  assert.equal(wide.zoom,1);
  const medium=buildPersonalizedLesson({steps:overlap,level:"beginner",videoId,duration,box:[.1,.1,.6,.2]});
  assert.equal(medium.zoom,1.5);
  const edge=buildPersonalizedLesson({steps:overlap,level:"advanced",videoId,duration,box:[0,0,.2,.2]});
  assert.equal(edge.zoom,1.5);
});

test("malformed metadata is rejected without inventing steps",()=>{
  const valid={steps:overlap,level:"beginner",videoId,duration,box};
  for(const patch of [
    {steps:[]},{steps:[...overlap,step(3,450,452,3),step(4,453,455,4)]},
    {level:"expert"},{duration:0},{duration:NaN},{box:null},{box:[.2,.2,0,.2]},
    {box:[.9,.1,.2,.2]},{videoId:""},
    {steps:[step(1,10,10,1)]},{steps:[step(1,-1,4,1)]},{steps:[step(1,10,600,1)]},
    {steps:[{rank:1,clip:{start:1,end:3},step:{row:1,change:"",why:"x",practice:"y"}}]}
  ]) assert.equal(buildPersonalizedLesson({...valid,...patch}),null);
});

test("planner does not mutate frozen inputs or ordinary merging",()=>{
  const input=freeze({
    steps:overlap.map(item=>freeze({...item,clip:{...item.clip},step:{...item.step}})),
    level:"beginner",videoId,duration,box:[...box]
  });
  const plan=buildPersonalizedLesson(input);
  assert.equal(plan.chapters.length,2);
  assert.equal(input.steps[0].clip.start,438);
  const merged=planLesson(overlap.map(item=>item.clip),1);
  assert.deepEqual(merged.map(c=>[c.start,c.end]),[[438,444]]);
});

test("identical source intervals keep distinct chapter identities",()=>{
  const same=[step(1,20,24,2),step(2,20,24,1)];
  const plan=buildPersonalizedLesson({steps:same,level:"advanced",videoId,duration,box});
  assert.deepEqual(plan.chapters.map(c=>[c.index,c.row,c.rank]),[[0,2,1],[1,1,2]]);
  assert.deepEqual(plan.parts.map(p=>[p.chapter,p.row,p.start,p.end]),[[0,2,20,24],[1,1,20,24]]);
});
