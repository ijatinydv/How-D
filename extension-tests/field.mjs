import {spawnSync} from "node:child_process";
import {Index} from "../extension/index.mjs";
import assert from "node:assert/strict";

for(const [file,start,end,box,stages] of [
  ["Speedpainting_timelapse_Krita_2.8.webm",94,110,[.386,.285,.02,.105],[[99,101]]],
  ["Krita_tech_demo_-_Transform_tool.webm",72,86,[.45,.36,.08,.18],[[76,79],[81,83],[84,86]]]
]){
  const result=spawnSync("ffmpeg",["-loglevel","error","-ss",String(start),"-i",".cache/"+file,
    "-t",String(end-start),"-vf","fps=4,scale=320:180","-pix_fmt","rgba","-f","rawvideo","pipe:1"],
    {maxBuffer:24*1024*1024});
  assert.equal(result.status,0,result.stderr?.toString());
  const index=new Index(), size=320*180*4;
  for(let i=0;i<result.stdout.length;i+=size)
    index.add(start+i/size/4,new Uint8ClampedArray(result.stdout.subarray(i,i+size)));
  const hits=index.find(box);
  const stagesFound=stages.filter(([a,b])=>hits.some(hit=>hit.time<b && hit.end-.85>=a));
  console.log(file,hits,"stage overlap",stagesFound.length,"/",stages.length);
  assert.equal(index.find([.001,.3,.025,.12]).length,0);
  assert.ok(hits.length>0);
}
