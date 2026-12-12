import React from 'react';
import {AbsoluteFill, Composition, CanvasImage, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {Video, Audio} from '@remotion/media';
import type {Caption} from '@remotion/captions';
import captionData from './captions.json';
import './style.css';
import {IconStory} from './IconStory';

const C='#507cff';
const clamp={extrapolateLeft:'clamp',extrapolateRight:'clamp'} as const;
const ease=Easing.bezier(.16,1,.3,1);
const anim=(t:number,a:number,b:number)=>interpolate(t,[a,b],[0,1],{...clamp,easing:ease});
const appear=(t:number,start:number,end:number)=>anim(t,start,start+.35)*(1-anim(t,end-.25,end));

const Human=()=> <svg width="68" height="68" viewBox="0 0 80 80"><circle cx="40" cy="24" r="14" fill="currentColor"/><path d="M12 71C12 38 68 38 68 71Z" fill="currentColor"/></svg>;
const Robot=()=> <svg width="68" height="68" viewBox="0 0 80 80"><rect x="12" y="22" width="56" height="48" rx="14" fill="currentColor"/><path d="M40 22V13" stroke="currentColor" strokeWidth="6"/><circle cx="40" cy="9" r="5" fill="currentColor"/><circle cx="28" cy="41" r="5" fill="#081121"/><circle cx="52" cy="41" r="5" fill="#081121"/><path d="M28 57H52" stroke="#081121" strokeWidth="5" strokeLinecap="round"/></svg>;

const Chat=({side,t}:{side:'left'|'right',t:number})=>{
 const left=side==='left', start=left?8.55:8.78;
 const p=anim(t,start,start+.52);
 const reveal=left?11.45:12.79;
 const revealOpacity=appear(t,reveal,14.23);
 const ask=t>14.26;
 const pass=t>=23.56;
 
 const pulse=.65+.35*Math.sin(t*2+(left?0:2));
 return <div style={{position:'absolute',left:left?80:582,top:165,width:418,height:334,borderRadius:25,overflow:'hidden',background:'linear-gradient(145deg,#131e35,#060b16 62%)',border:`2px solid rgba(103,144,255,${.35+.18*pulse})`,boxShadow:`0 14px 55px #0009, 0 0 ${28+18*pulse}px #1b4ddb30`,opacity:p,translate:`${(left?-1:1)*(1-p)*130}px ${18*(1-p)+Math.sin(t*1.2+(left?0:1.4))*4}px`,rotate:`${(left?-2:2)*(1-p)}deg`}}>
   <div style={{height:62,padding:'0 22px',display:'flex',alignItems:'center',gap:9,borderBottom:'1px solid #7394cb26',color:'#e4edff',fontSize:25,fontWeight:700,letterSpacing:2}}>
    <div style={{display:'flex',gap:7,marginRight:12}}>{[0,1,2].map(i=><div key={i} style={{width:7,height:7,background:i===0?C:'#49607e',borderRadius:'50%'}}/>)}</div><svg width="38" height="32" viewBox="0 0 38 32" style={{color:"#9cb9ff"}}><path d="M5 3h28a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H17l-9 5v-5H5a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z" fill="currentColor"/><path d="M10 11h18M10 17h12" stroke="#15213c" strokeWidth="3" strokeLinecap="round"/></svg><span style={{marginLeft:'auto',fontSize:22,color:'#7199ff'}}>●</span>
   </div>
   <div style={{padding:'24px 22px',position:'relative',height:270}}>
    {revealOpacity>.02?<div style={{position:'absolute',inset:0,display:'flex',alignItems:'center',justifyContent:'center',flexDirection:'column',gap:9,color:left?'#dbe8ff':'#8aaaff',opacity:revealOpacity,scale:.9+.1*revealOpacity}}><div style={{scale:1.7}}>{left?<Human/>:<Robot/>}</div></div>:<>
    {!ask&&<div style={{position:'absolute',inset:0,display:'flex',alignItems:'center',justifyContent:'center',fontSize:95,fontWeight:700,color:'#b1c8ff',textShadow:'0 0 35px #396dffa0'}}>?</div>}
    {ask&&<>
     <div style={{background:'#2049b2',borderRadius:'15px 15px 3px 15px',height:58,width:230,marginLeft:'auto',padding:'13px 18px',opacity:anim(t,14.26,14.6)}}><div style={{height:7,borderRadius:8,background:'#d4e2ff',width:'85%',marginBottom:7}}/><div style={{height:7,borderRadius:8,background:'#a7c5ff',width:'55%'}}/></div>
     <div style={{background:'#233049',border:'1px solid #9ebaff21',borderRadius:'15px 15px 15px 3px',width:246,padding:'17px 18px',marginTop:15,opacity:anim(t,left?15.72:16.02,left?16.05:16.35),translate:`0 ${(1-anim(t,15.72,16.05))*15}px`}}>{[190,156,178].map((w,i)=><div key={i} style={{height:7,borderRadius:8,background:i?'#6882aa':'#b5c8e8',width:w,marginBottom:i===2?0:8,opacity:.55+.4*Math.sin(t*1.1+i)**2}}/>)}</div>
     <div style={{display:'flex',gap:9,marginTop:19,marginLeft:9}}>{[0,1,2].map(i=><div key={i} style={{width:9,height:9,borderRadius:'50%',background:'#91b0ff',opacity:.25+.7*Math.max(0,Math.sin(t*4-i))}}/>)}</div>
    </>}
    </>}
   </div>
   {pass&&!left&&<div style={{position:'absolute',inset:0,background:'#0b153bf5',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:8,opacity:anim(t,23.56,23.9)}}><div style={{width:102,height:102,border:'3px solid #8db7ff',borderRadius:'50%',fontSize:76,lineHeight:'94px',color:'#a5c8ff',textAlign:'center'}}>✓</div></div>}
 </div>
}

const Court=()=>{
 const {fps}=useVideoConfig();const t=useCurrentFrame()/fps;
 const opacity=appear(t,7.45,25.05);
 if(!opacity)return null;
 return <AbsoluteFill style={{opacity}}>
   <div style={{position:'absolute',left:0,top:0,width:1080,height:650,transform:'translateY(110px) scale(.8)',transformOrigin:'540px 0'}}>
   <Chat side="left" t={t}/><Chat side="right" t={t}/>
   <svg width="1080" height="600" style={{position:'absolute',inset:0,opacity:appear(t,14.25,23.4)}}><path d="M530 456Q330 540 280 396M550 456Q750 540 800 396" stroke="#709cff" strokeWidth="2" fill="none" strokeDasharray="7 12" strokeDashoffset={-t*40} opacity=".48"/></svg>
   <CanvasImage src={staticFile('judge.png')} style={{position:'absolute',left:375,top:260,width:330,height:330,opacity:anim(t,7.55,8),translate:`0 ${45*(1-anim(t,7.55,8))}px`,scale: .94+.06*anim(t,7.55,8),filter:'drop-shadow(0 15px 23px #000a)'}}/>
   {t>21.16&&t<23.55&&<div style={{position:'absolute',left:480,top:246,color:'#f4d9a3',fontSize:68,fontWeight:700,textShadow:'0 0 26px #b7804d',opacity:anim(t,21.16,21.4)}}>?</div>}
   </div>
 </AbsoluteFill>
}

const TopStage=()=>{
 const {fps}=useVideoConfig();const t=useCurrentFrame()/fps;
 return <div style={{position:'absolute',left:0,top:0,width:1080,height:550,background:'linear-gradient(180deg,rgba(117,78,61,.26) 0%,rgba(117,78,61,.24) 62%,rgba(117,78,61,.13) 80%,transparent 100%)'}}>
  <div style={{position:'absolute',left:170,top:115,width:740,height:370,background:'radial-gradient(ellipse,rgba(130,86,65,.08),transparent 66%)',translate:`${Math.sin(t*.6)*24}px 0`}}/>
  {Array.from({length:18},(_,i)=><div key={i} style={{position:'absolute',left:175+(i*137)%730,top:155+(i*47+t*(i%2?5:-4)+340)%290,width:i%3+1,height:i%3+1,borderRadius:'50%',background:'#e5c7ae',opacity:.08+.14*Math.sin(t+i)**2}}/>)}
 </div>
}

const Captions=()=>{
 const {fps}=useVideoConfig();const t=useCurrentFrame()/fps;
 const data=captionData as Caption[];
 const i=data.findIndex((c,i)=>t*1000>=c.startMs&&t*1000<(i<data.length-1?Math.min(c.endMs+80,data[i+1].startMs):c.endMs));
 if(i<0)return null;
 const c=data[i]; const rel=t-c.startMs/1000;
 const n=Math.max(1,Math.ceil(c.text.length*Math.min(1,rel/.12)));
 return <div style={{position:'absolute',top:1430,left:74,width:932,textAlign:'center',color:'#fff',fontWeight:700,fontSize:57,lineHeight:1.2,letterSpacing:-1,whiteSpace:'pre-line',textShadow:'0 3px 9px #0009',translate:`0 ${interpolate(rel,[0,.14],[5,0],clamp)}px`}}>
   <span style={{display:'inline-block',position:'relative',maxWidth:932,padding:'16px 23px',borderRadius:18,background:'rgba(6,12,24,.76)',boxShadow:'0 4px 20px #0002'}}><span style={{visibility:'hidden'}}>{c.text}</span><span style={{position:'absolute',left:23,right:23,top:16}}>{c.text.slice(0,n)}</span></span>
 </div>
}

export const Reel:React.FC=()=>{
 const {fps}=useVideoConfig();
 return <AbsoluteFill style={{background:'#070c16',fontFamily:'ReelText, sans-serif'}}>
   <Sequence name="Видео · скорость 1,1×" from={0} premountFor={fps}>
    <Video src={staticFile('base.mp4')} premountFor={fps} style={{width:'100%',height:'100%',objectFit:'cover'}} />
    <Captions/>
   </Sequence>
   <TopStage/>
   <AbsoluteFill style={{translate:'0 -90px'}}>
    <IconStory/>
    <Court/>
   </AbsoluteFill>
   <Audio src={staticFile('sfx.wav')} premountFor={fps}/>
 </AbsoluteFill>
}
export const MyComposition=()=> <Composition id="Reel-Turing" component={Reel} durationInFrames={1358} fps={30} width={1080} height={1920}/>;
