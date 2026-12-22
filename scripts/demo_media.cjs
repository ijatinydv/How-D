// Original synthetic examples. Capture cumulative vector edits on a fixed canvas.
const {chromium}=require('../web/node_modules/@playwright/test');
const {spawnSync}=require('node:child_process');
const {mkdirSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const root=join(__dirname,'..');
const ink='#222233', teal='#00776c', coral='#ed6149';
const rect=(x,y,w,h,r,fill)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
const path=(d,fill='none',stroke=ink,width=6)=>`<path d="${d}" stroke="${stroke}" fill="${fill}" stroke-width="${width}" stroke-linecap="round"/>`;
const dot=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const text=(x,y,size,label,color=ink)=>`<text x="${x}" y="${y}" font-family="Arial" font-weight="bold" font-size="${size}" fill="${color}">${label}</text>`;
const eye=(x)=>path(`M${x} 342 q44 -53 97 -2 q-40 39 -97 2`,'white');
const hair='M417 396 Q302 71 607 55 Q942 10 874 413 L799 348 Q765 253 750 182 Q638 268 474 261 L465 369Z';
const button=(radius)=>rect(303,479,350,88,radius,teal);
const panel=(n)=>rect(1010,180,224,60,8,'#edf1f6')+text(1030,219,23,'Radius    '+n);
const scenes={
portrait:[rect(0,0,1280,720,0,'#fff3df'),[
 [2,dot(640,363,334,'#ffce76')],
 [6,path('M285 720 Q325 565 564 572 L720 572 Q938 569 1004 720',teal)],
 [10,path('M560 461 L555 586 Q644 676 722 586 L713 462','#e99673')],
 [14,path('M435 266 Q452 558 638 570 Q825 552 844 263 Q807 72 618 98 Q452 124 435 266','#ffba90')],
 [18,path(hair,ink)],
 [22,eye(510)],
 [26,eye(683)],
 [30,dot(557,337,20,teal)+dot(731,337,20,teal)],
 [34,path('M641 343 L623 405 L649 410')],
 [38,path('M588 455 Q640 484 685 452 Q634 526 588 455',coral)],
 [42,path('M424 230 Q468 109 593 96 M719 99 Q829 105 843 254','none','#655170',10)],
 [46,dot(557,337,11,ink)+dot(731,337,11,ink)],
 [50,path('M511 291 Q552 270 597 286 M687 285 Q722 270 766 290','none',ink,10)],
 [54,dot(565,329,7,'white')+dot(739,329,7,'white')]]],
button:[rect(0,0,1280,720,0,'#e0e5ed')+rect(960,0,320,720,0,'white')+text(1010,80,24,'Properties')+panel(0),[
 [2,rect(239,66,478,580,36,'white')],
 [6,rect(275,101,406,198,18,'#ffc654')],
 [10,dot(480,200,68,'#ff835e')],
 [14,path('M276 280 L385 166 L518 299 H294 Q276 298 276 280',teal,'none')],
 [18,path('M392 299 L568 139 L681 255 V280 Q681 299 663 299Z','#143d40','none')],
 [22,text(301,365,37,'Beyond the peaks')],
 [26,text(302,414,22,'A guide to the highlands','#657187')],
 [30,button(0)],
 [36,panel(44)],
 [38,rect(303,479,350,88,0,'white')+button(44)],
 [43,text(388,534,29,'Explore now','white')],
 [48,rect(1010,302,224,60,8,'#edf1f6')+text(1030,341,23,'Font     18 px')],
 [53,text(391,598,18,'Free for everyone','#53657a')]]],
equation:[rect(0,0,1280,720,0,'#f5f3ec')+text(105,100,30,'01    /    Solve for x',teal)+text(755,100,30,'02    /    Solve for y',teal)+rect(636,60,3,590,1,'#d4d5d1'),[
 [3,text(108,208,56,'2x + 6 = 14')],
 [9,text(758,208,56,'3y + 4 = 19')],
 [15,text(108,306,46,'− 6         − 6',coral)],
 [21,text(758,306,46,'− 4         − 4',coral)],
 [27,text(108,410,56,'2x = 8')],
 [33,text(758,410,56,'3y = 15')],
 [39,text(108,492,46,'÷ 2     ÷ 2',coral)],
 [45,text(758,492,46,'÷ 3     ÷ 3',coral)],
 [51,text(108,604,62,'x = 4',teal)],
 [55,text(758,604,62,'y = 5',teal)]]]
};
async function render(){
 const browser=await chromium.launch({channel:process.env.HOWD_BROWSER || 'chrome'});
 try {
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 for(const [name,[background,edits]] of Object.entries(scenes)){
  const dir=join(root,'.cache/howd',name);
  mkdirSync(dir,{recursive:true});
  const rows=[[0,background],...edits];
  let content='',list='';
  for(const [i,[time,layer]] of rows.entries()){
   content+=layer;
   await page.setContent('<body style="margin:0"><svg width="1280" height="720">'+content+'</svg>');
   await page.screenshot({path:join(dir,i+'.png')});
   list+="file '"+i+".png'\nduration "+((rows[i+1]?.[0]??60)-time)+"\n";
  }
  writeFileSync(join(dir,'frames.txt'),list+"file '"+(rows.length-1)+".png'\n");
  const result=spawnSync('ffmpeg',['-v','error','-y','-f','concat','-i','frames.txt','-vf','fps=30','-t','60','-c:v','libx264','-pix_fmt','yuv420p',join(root,'fixtures/recordings',name+'.mp4')],{cwd:dir,stdio:'inherit'});
  if(result.status!==0)throw new Error('Failed to encode '+name);
 }
 }finally{await browser.close()}
}
render().catch(err=>{console.error(err);process.exitCode=1});
