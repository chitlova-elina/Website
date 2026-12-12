import React from 'react';
import {AbsoluteFill, CanvasImage, Easing, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

const limits={extrapolateLeft:'clamp',extrapolateRight:'clamp'} as const;
const ease=Easing.bezier(.16,1,.3,1);
const enter=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{...limits,easing:ease});
const visibility=(t:number,a:number,b:number)=>enter(t,a,a+.24)*(1-enter(t,b-.15,b));

// Local artwork bounds: x=175..905,y=265..565.
// Reel applies a shared−90px translation: visible y≈175..475, centered above the head.
const Defs=()=> <defs>
 <linearGradient id="story-metal" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#eef4ff"/><stop offset=".27" stopColor="#b6c8ea"/><stop offset=".48" stopColor="#526d9c"/><stop offset=".72" stopColor="#142c53"/><stop offset="1" stopColor="#8fb5ff"/></linearGradient>
 <linearGradient id="story-white" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffffff"/><stop offset=".35" stopColor="#d8e7ff"/><stop offset="1" stopColor="#638dcc"/></linearGradient>
 <linearGradient id="story-blue" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#76a4ff"/><stop offset=".3" stopColor="#3c6ef8"/><stop offset="1" stopColor="#0b245c"/></linearGradient>
 <linearGradient id="story-glass" x1="0" y1="0" x2=".7" y2="1"><stop stopColor="#223759"/><stop offset=".5" stopColor="#0c172b"/><stop offset="1" stopColor="#050a16"/></linearGradient>
 <radialGradient id="story-halo"><stop stopColor="#885e4b" stopOpacity=".10"/><stop offset="1" stopColor="#885e4b" stopOpacity="0"/></radialGradient>
 <radialGradient id="story-face" cx=".3" cy=".2" r=".8"><stop stopColor="#e5edff"/><stop offset=".38" stopColor="#9db6df"/><stop offset=".75" stopColor="#506b98"/><stop offset="1" stopColor="#1b3157"/></radialGradient>
 <filter id="story-shadow" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="12" stdDeviation="9" floodColor="#000" floodOpacity=".55"/></filter>
 <filter id="story-glow" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="5"/></filter>
 </defs>;

const Question=({x=0,y=0,scale=1,color='#c6d9ff'}:{x?:number;y?:number;scale?:number;color?:string})=><g transform={`translate(${x} ${y}) scale(${scale})`} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"><path d="M5 24C5-8 59-8 59 22C59 40 34 41 34 60"/><circle cx="34" cy="80" r="5" fill={color} stroke="none"/></g>;
const Check=({x=0,y=0,scale=1}:{x?:number;y?:number;scale?:number})=><g transform={`translate(${x} ${y}) scale(${scale})`}><path d="M3 30L23 50L62 6" stroke="#c7e3ff" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none"/></g>;

const Robot=({x,y,t,scale=1}:{x:number;y:number;t:number;scale?:number})=><g transform={`translate(${x} ${y+Math.sin(t*1.7)*3}) scale(${scale})`} filter="url(#story-shadow)">
 <ellipse cx="100" cy="222" rx="91" ry="17" fill="#244c9c" opacity=".2"/>
 <path d="M21 220L30 180Q38 162 76 155L124 155Q162 162 170 180L179 220Z" fill="url(#story-blue)" stroke="#a6c7ff" strokeWidth="1.5"/>
 <path d="M76 142L76 167Q100 186 124 167L124 142" fill="url(#story-metal)" stroke="#a2bce7" strokeWidth="1.4"/>
 <path d="M47 47Q47 25 72 21L128 21Q153 25 153 47V112Q151 143 125 155H75Q49 143 47 112Z" fill="url(#story-metal)" stroke="#c2d7f9" strokeWidth="2"/>
 <rect x="35" y="68" width="12" height="47" rx="6" fill="url(#story-blue)" stroke="#89abef"/><rect x="153" y="68" width="12" height="47" rx="6" fill="url(#story-blue)" stroke="#89abef"/>
 <path d="M61 65Q100 49 139 65L133 104Q100 116 67 104Z" fill="#071322" stroke="#4a739e" strokeWidth="1.4"/>
 <rect x="68" y="76" width="24" height="7" rx="3" fill="#71bcff"/><rect x="108" y="76" width="24" height="7" rx="3" fill="#71bcff"/>
 <rect x="68" y="76" width="24" height="7" rx="3" fill="#71bcff" filter="url(#story-glow)"/><rect x="108" y="76" width="24" height="7" rx="3" fill="#71bcff" filter="url(#story-glow)"/>
 <path d="M87 126H113M83 136H117" stroke="#142842" strokeWidth="3" strokeLinecap="round"/>
 <path d="M57 44L71 33H124" stroke="#eef6ff" strokeWidth="2" opacity=".7" fill="none"/>
 <path d="M45 184L71 206M155 184L129 206" stroke="#95b6ff" strokeWidth="2" opacity=".7"/>
 <circle cx="100" cy="205" r="9" fill="#05152a" stroke="#99bbff" strokeWidth="2"/><circle cx="100" cy="205" r="3" fill="#84baff"/>
 </g>;

const Human=({x,y,t,scale=1}:{x:number;y:number;t:number;scale?:number})=><g transform={`translate(${x} ${y+Math.sin(t*1.5+.8)*3}) scale(${scale})`} filter="url(#story-shadow)">
 <ellipse cx="100" cy="223" rx="90" ry="16" fill="#244c9c" opacity=".2"/>
 <path d="M16 220L24 190Q27 168 74 154L126 154Q173 168 176 190L184 220Z" fill="url(#story-metal)" stroke="#829fc8" strokeWidth="1.5"/>
 <path d="M75 128L74 160Q100 187 126 160L124 128Z" fill="url(#story-face)"/>
 <path d="M53 69Q46 18 99 14Q153 18 147 69L145 111Q139 143 102 155Q65 142 55 111Z" fill="url(#story-face)" stroke="#b7cbea" strokeWidth="1.5"/>
 <path d="M52 75Q35 28 72 14Q121-5 146 29Q158 47 147 77L133 52Q92 61 73 38Z" fill="#172a49" stroke="#6681ae" strokeWidth="1.5"/>
 <path d="M65 83Q77 75 88 81M113 81Q125 75 136 83" stroke="#344c73" strokeWidth="3" fill="none" strokeLinecap="round"/>
 <path d="M70 91H84M117 91H131" stroke="#0d2444" strokeWidth="3" fill="none" strokeLinecap="round"/>
 <path d="M101 90L96 111L105 113M84 128Q101 135 119 126" stroke="#3d567f" strokeWidth="2.5" fill="none" strokeLinecap="round"/>
 <path d="M63 60Q67 109 77 121" stroke="#e6eeff" strokeWidth="2" opacity=".37" fill="none"/>
 <path d="M50 176L86 214M150 176L114 214" stroke="#dbe6fa" strokeWidth="1.5" opacity=".45"/>
 </g>;

const Bubble=({x,y,t,scale=1,question=false}:{x:number;y:number;t:number;scale?:number;question?:boolean})=><g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#story-shadow)"><path d="M20 0H128Q148 0 148 20V82Q148 102 128 102H54L25 125V102H20Q0 102 0 82V20Q0 0 20 0Z" fill="url(#story-glass)" stroke="#8caff8" strokeWidth="2"/>{question?<Question x={46} y={15} scale={.8}/>:<>{[0,1,2].map(i=><circle key={i} cx={43+i*30} cy={52} r="7" fill="#bdd4ff" opacity={.4+.6*Math.max(0,Math.sin(t*4-i))}/>)}</>}</g>;

const MiniChat=({x,y,t,right=false}:{x:number;y:number;t:number;right?:boolean})=><g transform={`translate(${x} ${y+Math.sin(t*1.3+(right?2:0))*3})`} filter="url(#story-shadow)"><rect width="178" height="161" rx="17" fill="url(#story-glass)" stroke="#577dbb" strokeWidth="2"/><path d="M0 30H178" stroke="#577dbb" opacity=".55"/>{[0,1,2].map(i=><circle key={i} cx={15+i*10} cy="15" r="3" fill="#89aaff"/>)}<rect x="23" y="48" width="110" height="31" rx="9" fill="#284d9f"/><rect x="51" y="92" width="103" height="39" rx="9" fill="#354a6f"/><path d="M40 63H112M67 108H136M67 118H115" stroke="#b0c8f1" strokeWidth="4" strokeLinecap="round"/></g>;

const Clipboard=({x,y,t,checked=true}:{x:number;y:number;t:number;checked?:boolean})=><g transform={`translate(${x} ${y}) rotate(${-2+Math.sin(t*.8)*1})`} filter="url(#story-shadow)"><rect x="6" y="17" width="172" height="237" rx="21" fill="url(#story-blue)" stroke="#a7c4f5" strokeWidth="2"/><rect x="20" y="32" width="144" height="206" rx="12" fill="url(#story-glass)" stroke="#6b8dc5"/><path d="M65 9Q65 0 75 0H110Q121 0 121 9V29H65Z" fill="url(#story-metal)" stroke="#a6bbdc"/><path d="M48 78H135M48 102H116M48 126H135" stroke="#7997ca" strokeWidth="7" strokeLinecap="round"/>{checked?<g style={{opacity:enter(t%100,0,.5)}}><circle cx="92" cy="184" r="31" fill="#163978" stroke="#83b0ff" strokeWidth="2"/><Check x={73} y={167} scale={.62}/></g>:<Question x={70} y={160} scale={.6}/>}</g>;

const Clock=({x,y,t}:{x:number;y:number;t:number})=><g transform={`translate(${x} ${y})`} filter="url(#story-shadow)"><circle cx="61" cy="61" r="59" fill="url(#story-glass)" stroke="#a6c5fa" strokeWidth="4"/><circle cx="61" cy="61" r="48" fill="none" stroke="#365589" strokeWidth="2"/>{[0,1,2,3].map(i=><path key={i} d="M61 19V25" transform={`rotate(${i*90} 61 61)`} stroke="#b1c8ed" strokeWidth="3"/>)}<path d="M61 29V61L86 74" stroke="#dceaff" strokeWidth="5" fill="none" strokeLinecap="round" transform={`rotate(${(t-32.62)*24} 61 61)`}/><circle cx="61" cy="61" r="5" fill="#75a9ff"/></g>;

const Pair=({t,kind}:{t:number;kind:'intro'|'compare'|'ending'})=>{
 const gap=kind==='compare'?enter(t,37,39.4)*35:0;
 const showHuman=kind==='intro'?enter(t,.8,1.35):1;
 return <>
  <ellipse cx="380" cy="160" rx="330" ry="160" fill="url(#story-halo)" opacity=".45"/>
  <Robot x={55+gap} y={37} t={t}/><g opacity={showHuman}><Human x={505-gap} y={37} t={t}/></g>
  <path d={`M275 176H${465}`} stroke="#537fca" strokeWidth="2" strokeDasharray="5 10" strokeDashoffset={-t*32} opacity=".6"/>
  {kind==='ending'?<g transform="translate(337 121)" stroke="#bdd4ff" strokeWidth="7" strokeLinecap="round"><path d="M0 20H78M0 50H78M58 0L21 72"/></g>:<Question x={346} y={111} scale={1.05}/>}
  {kind==='intro'&&<g opacity={enter(t,1.1,1.4)}><Bubble x={289} y={228} t={t} scale={.62}/></g>}
  {kind==='compare'&&<path d="M380 30V90M380 223V288" stroke="#87aaff" strokeWidth="2" opacity={1-enter(t,36.5,39.2)} strokeDasharray="7 10"/>}
 </>;
};

export const IconStory:React.FC=()=>{
 const {fps}=useVideoConfig();const t=useCurrentFrame()/fps;
 const phases=[{a:0,b:3.5},{a:3.5,b:7.45},{a:25.05,b:26.3},{a:26.3,b:32.62},{a:32.62,b:35.5},{a:35.5,b:40.25},{a:40.25,b:45.2667}];
 const index=phases.findIndex(x=>t>=x.a&&t<x.b);
 if(index<0)return null;
 const {a,b}=phases[index];const p=visibility(t,a,b);
 return <AbsoluteFill style={{opacity:p,pointerEvents:'none'}}>
  <svg width="1080" height="640" viewBox="0 0 1080 640" style={{position:'absolute',left:0,top:0,overflow:'visible'}}><Defs/><g transform={`translate(160 ${250+(1-enter(t,a,a+.35))*10})`}>
   {index===0&&<Pair t={t} kind="intro"/>}
   {index===1&&<>
    <ellipse cx="380" cy="165" rx="300" ry="145" fill="url(#story-halo)" opacity=".4"/>
    <path d="M185 160H285M475 160H570" fill="none" stroke="#7199db" strokeWidth="2" strokeDasharray="6 9" strokeDashoffset={-t*26}/>
    <g opacity={enter(t,3.5,3.8)}><MiniChat x={18} y={85} t={t}/></g>
    <g opacity={enter(t,3.85,4.2)}><MiniChat x={564} y={85} t={t} right/></g>
    <g opacity={enter(t,4.4,4.8)}><Clipboard x={288} y={31} t={t}/></g>
    {t<4.6&&<Question x={351} y={112} scale={1}/>} 
   </>}
   {index===2&&<><ellipse cx="380" cy="165" rx="210" ry="145" fill="url(#story-halo)"/><Bubble x={300} y={75} t={t} scale={1.08} question/></>}
   {index===3&&<>
    <ellipse cx="380" cy="165" rx="320" ry="145" fill="url(#story-halo)" opacity=".45"/>
    <rect x="68" y="48" width="204" height="204" rx="49" fill="url(#story-glass)" stroke="#9cbeff" strokeWidth="2" filter="url(#story-shadow)"/>
    <path d="M91 72Q98 59 123 59H226" stroke="#d8e7ff" strokeWidth="2" opacity=".38" fill="none"/>
    <Human x={505} y={37} t={t}/><path d="M294 168H472" stroke="#6e9bdc" strokeWidth="2" strokeDasharray="5 9" strokeDashoffset={-t*32}/>
    <Question x={345} y={113}/>
    <g opacity={enter(t,29.62,30.15)}><Bubble x={295} y={230} t={t} scale={.61}/></g>
   </>}
   {index===4&&<>
    <ellipse cx="380" cy="160" rx="280" ry="145" fill="url(#story-halo)" opacity=".4"/>
    <Clipboard x={192} y={31} t={t} checked={false}/><Clock x={440} y={88} t={t}/>
    <g opacity={enter(t,34.03,34.35)} stroke="#99baff" strokeWidth="6" strokeLinecap="round"><path d="M470 61L445 41M554 57L575 37"/></g>
   </>}
   {index===5&&<Pair t={t} kind="compare"/>}
   {index===6&&<>
    <g opacity={1-enter(t,43.85,44.18)}><Pair t={t} kind="ending"/><g opacity={enter(t,40.4,40.8)}><Bubble x={337} y={227} t={t} scale={.55} question/></g></g>
    <g opacity={enter(t,43.85,44.18)}><ellipse cx="380" cy="160" rx="250" ry="145" fill="url(#story-halo)" opacity=".7"/><Bubble x={276} y={49} t={t} scale={1.4}/><path d="M472 201L472 257L490 243L505 272L519 265L504 236L526 231Z" fill="url(#story-white)" stroke="#264271" strokeWidth="2"/></g>
   </>}
  </g></svg>
  {index===3&&<CanvasImage src={staticFile('chatgpt.svg')} style={{position:'absolute',left:262,top:332,width:136,height:136,translate:`0 ${Math.sin(t*1.1)*2}px`}}/>}
 </AbsoluteFill>;
};
