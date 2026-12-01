import React,{useRef,useState} from 'react';
import {RiArrowLeftSLine,RiArrowRightSLine} from '@remixicon/react';
import {normalizeLoop,spoolGeometry,OUTCOME_TEXT} from '../loop-spool.mjs';
import {resolveAsset} from '../asset.mjs';
import './loop-figure.css';

// The same spool as the 3D scene, drawn flat for the detail column and the mobile sheet: looking at the case's
// front, slightly from above. Rounds read bottom to top; arrows or a swipe step through them.
const RX=26,RY=78,CW=104,CH=148,SC=.32;
const pr=([x,y,z])=>[y,-z+x*SC];
const d=pts=>pts.map((p,i)=>(i?'L':'M')+pr(p).map(v=>v.toFixed(1)).join(' ')).join('');
const pad=n=>String(n).padStart(2,'0');
// split a path where it passes behind the case (x>0 is the far side)
function sides(pts){const out=[];let cur=[pts[0]],back=pts[0][0]>0;for(let k=1;k<pts.length;k++){const b=(pts[k][0]+pts[k-1][0])/2>0;if(b!==back){out.push({back,pts:cur});cur=[pts[k-1]];back=b;}cur.push(pts[k]);}out.push({back,pts:cur});return out;}

export function LoopFigure({singularity,image,name}){
 const loop=normalizeLoop(singularity);
 const [read,setRead]=useState(-1),[reveal,setReveal]=useState(false),touch=useRef(null);
 if(!loop)return null;
 const n=loop.rounds.length,g=spoolGeometry(loop,{rx:RX,ry:RY,z0:-8,z1:CH+8,start:-Math.PI/2,perTurn:56,entry:90});
 const back=[],front=[],labels=[];
 const add=(pts,attrs,key)=>sides(pts).forEach((s,k)=>(s.back?back:front).push(<path key={key+'-'+k} d={d(s.pts)} {...attrs}/>));
 g.rounds.forEach((r,i)=>{
  const age=(i+1)/n,on=read===i,walked=read>i,dim=read>=0&&!on;
  const op=on?1:dim?(walked?.4:.18):.3+.7*age;
  add(reveal?r.cut:r.path,{className:'lf-turn'+(on?' is-on':''),style:{strokeWidth:on?2.6:.8+1.2*age,opacity:op},'data-round':i},'r'+i);
  if(r.skipped)add(r.skipped,{className:'lf-skip',style:{opacity:walked?.8:.4}},'s'+i);
  if(reveal&&r.round.out==='reset'){const [x,y]=pr(r.endAt);front.push(<text key={'x'+i} className="lf-cross" x={x} y={y} style={{opacity:dim?.5:1}}>×</text>);}
  if(reveal&&r.tail)r.tail.forEach((pts,k)=>add(pts,{className:'lf-turn',style:{strokeWidth:(.8+1.2*age)*(.7-.25*k),opacity:op*(.7-.25*k),strokeDasharray:k?'1 3':undefined}},'t'+i+k));
  const [x,y]=pr(r.label);
  labels.push(<text key={'l'+i} className={'lf-label'+(on?' is-on':'')} x={x-10} y={y+4} data-round={i} style={{opacity:dim&&!walked?.55:1}}><tspan className="lf-num">{pad(i+1)}</tspan> {r.round.label}{r.round.also.map(x=><tspan key={x} className="lf-num"> {x}</tspan>)}</text>);
 });
 if(reveal&&g.earlier.length)g.earlier.forEach((pts,k)=>add(pts,{className:'lf-skip',style:{opacity:.3/(k+1)}},'e'+k));
 const entry=<path d={d(g.entry)} className="lf-path"/>;
 const exit=reveal&&g.exit?<path d={d(g.exit)} className="lf-path is-exit"/>:null;
 let outer=null;
 if(loop.outer){const M=-46,cy=-M,disc=<ellipse cx="0" cy={cy} rx={RY+18} ry={(RX+18)*SC*1.6} className="lf-disc"/>;
  outer=<g>{disc}{g.rounds.map((r,i)=>{const p=r.path[Math.round(r.path.length*(.15+.7*i/Math.max(1,n-1)))]??r.path[0],[x,y]=pr(p);return <line key={i} x1={x} y1={y} x2={x} y2={cy+(p[0])*SC} className="lf-string"/>;})}<text x={-RY-18} y={cy+28} className="lf-title">{loop.outer.label}</text></g>;}
 const cur=loop.rounds[read];
 const step=k=>setRead(r=>Math.max(-1,Math.min(n-1,r+k)));
 const vb=`${-RY-118} ${-g.top-46} ${2*RY+118+(reveal&&g.exit?250:70)} ${g.top+46+(loop.outer?110:46)}`;
 return <section className="loop-figure" aria-label={`特異點 循環 ${n} ${loop.unit}`}>
  <div className="lf-head"><span className="lf-tag"><svg width="16" height={6+n*2.4} viewBox={`0 0 16 ${6+n*2.4}`} aria-hidden="true">{Array.from({length:n},(_,i)=><ellipse key={i} cx="8" cy={3+i*2.4} rx="7" ry="2.2" style={{opacity:.3+.7*(i+1)/n}}/>)}</svg>特異點 循環 {n} {loop.unit}</span>
   <button className="lf-spoiler" aria-pressed={reveal} onClick={()=>setReveal(!reveal)}>顯示結局<span>含劇透</span></button></div>
  <svg className="lf-svg" viewBox={vb} role="img" aria-label={`${name}的循環結構`}
   onClick={e=>{const t=e.target.closest('[data-round]');if(t)setRead(+t.dataset.round);}}
   onTouchStart={e=>{touch.current=e.touches[0].clientX;}} onTouchEnd={e=>{if(touch.current==null)return;const dx=e.changedTouches[0].clientX-touch.current;if(Math.abs(dx)>40)step(dx<0?1:-1);touch.current=null;}}>
   {outer}<line x1={-RY-110} y1="0" x2={RY+(reveal&&g.exit?230:60)} y2="0" className="lf-rail"/>
   {back}
   <image href={resolveAsset(image)} x={-CW/2} y={-CH} width={CW} height={CH} preserveAspectRatio="xMidYMid slice"/>
   <rect x={-CW/2} y={-CH} width={CW} height={CH} className="lf-case"/>
   {entry}{front}{exit}{labels}
   <text x={-RY} y={-g.top-22} className="lf-title">{[loop.window,loop.place].filter(Boolean).join(' ')}</text>
  </svg>
  <div className="lf-step"><button aria-label="上一輪" disabled={read<0} onClick={()=>step(-1)}><RiArrowLeftSLine aria-hidden="true"/></button><output aria-live="polite">{read<0?<small>全部</small>:<>{pad(read+1)}<small> / {pad(n)}</small></>}</output><button aria-label="下一輪" disabled={read>=n-1} onClick={()=>step(1)}><RiArrowRightSLine aria-hidden="true"/></button></div>
  <p className="lf-name">{cur?<>{cur.label}{cur.also.map(a=><em key={a}>{a}</em>)}</>:[loop.window,loop.place].filter(Boolean).join(' ')}</p>
  {cur&&<p className="lf-sub">{cur.sub||[loop.window,loop.place].filter(Boolean).join(' ')}</p>}
  {cur?.note&&<p className="lf-note">{cur.note}</p>}
  {cur&&reveal&&<p className="lf-out">{OUTCOME_TEXT[cur.out]}</p>}
 </section>;
}
