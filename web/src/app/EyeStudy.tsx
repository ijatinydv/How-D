"use client";

import {useState} from "react";

const stages=["Outline","Iris","Shading","Highlights"];

export default function EyeStudy(){
  const [step,setStep]=useState(3);
  return <figure className="study">
    <div className="sheet">
      <div className="flex justify-between font-mono text-[11px] uppercase tracking-widest">
        <span>01 / Eye study</span><span>Interactive sketch</span>
      </div>
      <svg viewBox="0 0 560 315" role="img" aria-label={"Eye illustration · "+stages[step]}>
        <defs>
          <clipPath id="lid"><path d="M71 175Q244 -10 472 142Q329 311 71 175Z"/></clipPath>
          <radialGradient id="jade"><stop stopColor="#141e22" offset=".22"/><stop stopColor="#1b9680" offset=".57"/><stop stopColor="#5ffac0" offset=".85"/><stop stopColor="#163438" offset="1"/></radialGradient>
          <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(25)"><path d="M0 0V5" stroke="currentColor" strokeWidth="1.6"/></pattern>
        </defs>
        <g stroke="currentColor" fill="none" strokeLinecap="round">
          <path d="M29 188L510 130M110 233L471 198M265 18V276" opacity=".23" strokeDasharray="4 6"/>
          <path d="M77 156Q206 3 405 92M97 126Q230 4 389 83M164 225Q359 299 457 174" strokeWidth="2"/>
          <path d="M92 134Q220 -25 471 137Q225 1 92 134M201 239Q349 292 429 205Q362 268 201 239" fill="url(#hatch)" stroke="none"/>
          <path d="M71 175Q244 -10 472 142Q329 311 71 175Z" fill="#fff9ea" strokeWidth="4"/>
          <g clipPath="url(#lid)">
            {step>=1 && <g>
              <circle cx="273" cy="135" r="91" fill={step>=2?"url(#jade)":"#acead8"} strokeWidth="6"/>
              {step>=2 && Array.from({length:136},(_,i)=><path key={i} transform={"rotate("+i*360/136+" 273 135)"} d={"M273 "+(49+i*7%19)+"l"+(i%5-2)+" "+(10+i*17%35)} opacity={.3+i%7*.08} strokeWidth={1+i%3*.52}/>)}
              <circle cx="273" cy="135" r="42" fill="currentColor"/>
            </g>}
            {step>=2 && <path d="M44 210Q238 40 473 146L430 58L206 4Z" fill="url(#hatch)" stroke="none"/>}
            {step===3 && <g fill="white" stroke="none"><ellipse cx="308" cy="107" rx="23" ry="16" transform="rotate(-35 308 107)"/><circle cx="282" cy="125" r="7"/><circle cx="223" cy="176" r="5"/></g>}
          </g>
          <path d="M64 187Q238 -29 470 136Q498 147 518 124Q501 150 464 155Q237 5 64 187Z" fill="currentColor"/>
          {Array.from({length:16},(_,i)=>{
            const t=i/17+.11,x=71*(1-t)**2+488*t*(1-t)+472*t*t,y=175*(1-t)**2-20*t*(1-t)+142*t*t;
            return <path key={i} d={"M"+x+" "+(y-6)+"q"+(t*38-18)+" -4 "+(t*100-38)+" "+(-21-i%4*5)+"q"+(41-t*100)+" 39 "+(45-t*100)+" "+(21+i%4*5)} fill="currentColor"/>;
          })}
          <path d="M43 190Q230 -28 467 126M74 184Q300 313 474 149M215 242Q363 299 469 156" opacity=".55"/>
          <rect x="164" y="38" width="215" height="207" strokeWidth="1.8" strokeDasharray="6 5"/>
          {[[164,38],[379,38],[164,245],[379,245]].map(([x,y])=><rect key={x+"-"+y} x={x-5} y={y-5} width="10" height="10" fill="#69ffd0" strokeWidth="2"/>)}
          <path d="M366 215l19 66 12-23 24-6z" fill="currentColor" stroke="#fff9ea" strokeWidth="4"/>
        </g>
      </svg>
      <p className="font-mono text-xs">0{step+1} / 04  {stages[step]}</p>
    </div>
    <figcaption>
      <div className="flex items-center justify-between gap-2 px-1 pb-3 text-sm"><strong>How did the eye take shape?</strong><span className="text-xs text-muted">Pick a step</span></div>
      <div className="grid grid-cols-4 gap-1.5">
        {stages.map((name,i)=><button key={name} aria-pressed={step===i} onClick={()=>setStep(i)}
          className="rounded-lg bg-raised py-3 text-xs font-semibold text-muted hover:text-white aria-pressed:bg-accent aria-pressed:text-paper sm:text-sm">{name}</button>)}
      </div>
    </figcaption>
  </figure>;
}
