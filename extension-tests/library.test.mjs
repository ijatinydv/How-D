import test from "node:test";
import assert from "node:assert/strict";
import {lesson,timeline,library} from "../extension/library.mjs";
const data={version:1,title:"The eye",videoId:"1234567890a",duration:60,
  clips:[{start:4,end:6,image:"private"},{start:20,end:23}],box:[.2,.1,.2,.3],repeat:2,
  rate:.5,zoom:2,captions:[{start:4,end:6,text:"Watch here"}]};
test("seek across omitted footage and repeated segments",()=>{
  const t=timeline(lesson(data));
  assert.equal(t.length,10);
  assert.equal(t.from(2)[0].pass,2);
  assert.equal(t.from(4)[0].start,20);
  assert.equal(t.from(5.5)[0].start,21.5);
  assert.equal(t.from(9)[0].start,22);
  assert.deepEqual(t.from(10),[]);
  assert.equal(t.parts[2].start,20);
});
test("library stores only the allowed fields and isolates corrupt records",()=>{
  const map=new Map([["howd.lesson.v1.bad","{"],["other","keep"]]);
  const db=library({get length(){return map.size;},key:i=>[...map.keys()][i],
    getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)});
  const key=db.save({...data,goal:"private",frames:["private"]});
  assert.equal(map.get(key).includes("private"),false);
  assert.equal(db.list()[0].data,null);
  assert.deepEqual(db.list()[1].data,lesson(data));
  assert.throws(()=>db.remove("other"));
  db.remove(key);
  assert.equal(db.list().length,1);
});
test("reject invalid sources, times and practice controls",()=>{
  for(const patch of [{videoId:"bad"},{clips:[]},{duration:19},{box:[1,0,1,1]},
    {repeat:100},{zoom:5},{rate:-1},{captions:[{start:0,end:2,text:"x".repeat(321)}]}])
    assert.throws(()=>lesson({...data,...patch}));
});
test("old saved lessons reopen without teaching metadata or caption edits",()=>{
  const record=lesson({...data,goal:"private",level:"advanced",teach:true});
  assert.deepEqual(Object.keys(record).sort(),
    ["box","captions","clips","duration","rate","repeat","title","version","videoId","zoom"]);
  assert.deepEqual(record.captions,[{start:4,end:6,text:"Watch here"}]);
  assert.equal(JSON.stringify(record).includes("private"),false);
  assert.equal(JSON.stringify(record).includes("advanced"),false);
});
