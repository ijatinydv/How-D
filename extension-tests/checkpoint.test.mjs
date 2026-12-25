import test from "node:test";
import assert from "node:assert/strict";
import {holdAfter,replayStart,heldPart} from "../extension/checkpoint.mjs";
import {timeline,lesson} from "../extension/library.mjs";

const record=lesson({
  version:1,title:"Hold",videoId:"ZUzMB2T0yC4",duration:500,box:[.12,.18,.16,.14],
  zoom:2,rate:.5,repeat:2,
  clips:[{start:438,end:443},{start:441,end:444}],
  captions:[{start:438,end:443,text:"A"},{start:441,end:444,text:"B"}],
  personalized:{kind:"personalized",pauseAfter:[0],captionSteps:[0,1]}
});
const track=timeline(record);

test("beginner holds only after the last pass of a nonfinal chapter",()=>{
  assert.equal(holdAfter(track.parts[0],track),null);
  const hold=holdAfter(track.parts[1],track);
  assert.deepEqual(hold,{chapter:0,replayAt:0,continueAt:10,final:false});
  assert.equal(holdAfter(track.parts[2],track),null);
  assert.equal(holdAfter(track.parts[3],track),null);
});

test("replay this step starts at pass 1 of the completed chapter",()=>{
  assert.equal(replayStart(track,0),0);
  assert.equal(replayStart(track,1),10);
});

test("checkpoint display stays on the completed overlapping chapter",()=>{
  const hold=holdAfter(track.parts[1],track);
  const shown=heldPart(hold,track);
  assert.equal(shown.chapter,0);
  assert.equal(shown.pass,2);
  assert.equal(shown.cues[0].text,"A");
  assert.equal(track.parts.findLast(part=>part.offset<=hold.continueAt).chapter,1);
  const done=heldPart({final:true,chapter:1},track);
  assert.equal(done.chapter,1);
  assert.equal(done.cues[0].text,"B");
});

test("final completion is not treated as a mid-lesson hold",()=>{
  const one=timeline(lesson({
    version:1,title:"One",videoId:"ZUzMB2T0yC4",duration:60,box:[.12,.18,.16,.14],
    zoom:2,rate:.5,repeat:2,clips:[{start:10,end:14}],
    captions:[{start:10,end:14,text:"A"}],
    personalized:{kind:"personalized",pauseAfter:[],captionSteps:[0]}
  }));
  assert.equal(holdAfter(one.parts[0],one),null);
  assert.equal(holdAfter(one.parts[1],one),null);
});
