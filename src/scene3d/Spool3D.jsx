import React from 'react';
import {spoolGeometry,leftmostAngle} from '../loop-spool.mjs';

// A loop work's time thread, wound around its case in the 3D scene. Built from short tape strips standing on
// the spool's surface, so the browser sorts them against the case itself: the back half really goes behind.
// open: 0 = far-view hint (tight hairline turns around the case's waist), 1 = fully wound, readable.
// Drawn in the lifted case's own frame (the host carries the lift, eased like the case); floor is where the rail
// lies in that frame (-lift), needed only once the thread runs down to it. Closed spools never re-render on scroll.
const lerp=(a,b,t)=>a+(b-a)*t;

function strips(points,{cls='',band=0,hit=0,style,round}){
 const out=[];
 for(let k=0;k<points.length-1;k++){
  const a=points[k],b=points[k+1],dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],flat=Math.hypot(dx,dy),len=Math.hypot(flat,dz);
  if(len<.01)continue;
  out.push(<i key={k} className={'s3d-tape '+cls} data-round={round} style={{...style,width:len+.6,height:Math.max(band,hit),'--band':band+'px',
   transform:`translate3d(${(a[0]+b[0])/2}px,${(a[1]+b[1])/2}px,${(a[2]+b[2])/2}px) rotateZ(${Math.atan2(dy,dx)}rad) rotateY(${-Math.atan2(dz,flat)}rad) rotateX(90deg) translate(-50%,0)`}}/>);
 }
 return out;
}
// Text and marks that always face the screen: undo the camera's tilt and turn, then step toward the viewer so
// the browser's depth sorting never tucks them behind a tape strip or the case.
function Billboard({at,turn,tilt,className,children,style,...rest}){
 return <span className={'s3d-spool-board '+(className||'')} style={{...style,transform:`translate3d(${at[0]}px,${at[1]}px,${at[2]}px) rotateZ(${-turn}deg) rotateX(${-tilt}deg) translateZ(48px)`}} {...rest}><span>{children}</span></span>;
}
const pad=n=>String(n).padStart(2,'0');

export const Spool3D=React.memo(function Spool3D({loop,w:cw,h:ch,grow,floor=0,open,read=-1,hover=-1,reveal=false,turn,tilt,interactive,rail=0}){
 const n=loop.rounds.length,W=cw*grow,H=ch*grow,o=open;
 const rx=lerp(10,34,o),ry=lerp(W/2+4,W/2+20,o),mid=H*.5;
 const z0=lerp(mid-n*1.6,-12,o),z1=lerp(mid+n*1.6,H+12,o);
 const g=spoolGeometry(loop,{rx,ry,z0,z1,start:leftmostAngle(rx,ry,turn),perTurn:o>.3?44:24,entry:150+ry*.3,rail,floor});
 const band=lerp(0,6,o),body=Math.min(1,Math.max(0,(o-.1)/.6)),lab=Math.min(1,Math.max(0,(o-.55)/.45));
 const parts=[];
 const pathStyle=(width,opacity,extra)=>({'--w':width+'px','--a':opacity,...extra});
 // outer world: a disc under the floor, one string up to every round
 if(loop.outer&&body>0){
  const M=floor-56*o,dr=24;
  parts.push(<i key="disc" className="s3d-spool-disc" style={{width:2*(rx+dr),height:2*(ry+dr),marginLeft:-(rx+dr),marginTop:-(ry+dr),transform:`translateZ(${M}px)`,opacity:body}}/>);
  g.rounds.forEach((r,i)=>{const p=r.path[Math.min(r.path.length-1,Math.round(r.path.length*(.15+.7*i/Math.max(1,n-1))))];
   parts.push(<i key={'str'+i} className="s3d-spool-string" style={{height:p[2]-M,transform:`translate3d(${p[0]}px,${p[1]}px,${M}px) rotateX(90deg)`,opacity:.55*body}}/>);});
  if(lab)parts.push(<Billboard key="outer" at={[-rx-dr,-ry-dr,M]} turn={turn} tilt={tilt} className="is-title" style={{opacity:lab}}>{loop.outer.label}</Billboard>);
 }
 if(body>0)parts.push(...strips(g.entry,{cls:'is-path',style:pathStyle(1.6,body)}).map(e=>React.cloneElement(e,{key:'in'+e.key})));
 if(reveal&&body>0)g.earlier.forEach((pts,k)=>parts.push(...strips(pts,{cls:'is-skip',style:pathStyle(.8,.3*body/(k+1))}).map(e=>React.cloneElement(e,{key:'e'+k+'-'+e.key}))));
 if(reveal&&lab&&g.earlier.length){const p=g.rounds[0].label;parts.push(<Billboard key="earlier" at={[p[0],p[1],p[2]-g.G*.9]} turn={turn} tilt={tilt} className="is-label is-note" style={{opacity:lab}}>更早的輪次 未計</Billboard>);}
 g.rounds.forEach((r,i)=>{
  const age=(i+1)/n,on=read===i,hv=hover===i&&!on,walked=read>i,dim=read>=0&&!on&&!hv;
  const a=o<.3?.55+.45*age:hv||on?1:dim?(walked?.4:.16):.3+.7*age;
  const w=o<.3?.7+.5*age:on?2.6:hv?2.2:.8+1.2*age;
  const fill=(on?.24:hv?.16:.07*age)*body;
  parts.push(...strips(reveal?r.cut:r.path,{band,hit:interactive?14:0,round:interactive?i:undefined,cls:interactive?'is-round':'',style:pathStyle(w,a,{'--f':fill})}).map(e=>React.cloneElement(e,{key:'r'+i+'-'+e.key})));
  if(r.skipped&&body>0)parts.push(...strips(r.skipped,{cls:'is-skip',style:pathStyle(walked?1.2:.8,(walked?.8:.4)*body)}).map(e=>React.cloneElement(e,{key:'s'+i+'-'+e.key})));
  if(reveal&&body>0){
   if(r.round.out==='reset')parts.push(<Billboard key={'x'+i} at={r.endAt} turn={turn} tilt={tilt} className="is-cross" style={{opacity:body*(dim?.5:1)}}>×</Billboard>);
   if(r.tail)r.tail.forEach((pts,k)=>parts.push(...strips(pts,{cls:k?'is-skip':'',style:pathStyle(w*(.7-.25*k),a*(.7-.25*k))}).map(e=>React.cloneElement(e,{key:'t'+i+k+'-'+e.key}))));
  }
  if(lab)parts.push(<Billboard key={'l'+i} at={r.label} turn={turn} tilt={tilt} className={'is-label'+(on||hv?' is-on':'')+(on?' is-read':'')} data-round={interactive?i:undefined} style={{opacity:lab*(dim&&!walked?.55:1)}}>
   <small>{pad(i+1)}</small>{r.round.label}{r.round.also.map(x=><em key={x}>{x}</em>)}</Billboard>);
 });
 if(reveal&&g.exit&&body>0)parts.push(...strips(g.exit,{cls:'is-path',style:pathStyle(2.4,body)}).map(e=>React.cloneElement(e,{key:'out'+e.key})));
 if(lab)parts.push(<Billboard key="win" at={[-rx,-ry,Math.max(g.top,H)+26]} turn={turn} tilt={tilt} className="is-title" style={{opacity:lab}}>{[loop.window,loop.place].filter(Boolean).join(' ')}</Billboard>);
 return <div className={'s3d-spool'+(interactive&&o>.6?' is-live':'')} aria-hidden="true">{parts}</div>;
});
