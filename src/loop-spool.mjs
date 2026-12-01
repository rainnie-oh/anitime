// Loop singularities ("特異點" of kind loop): the time thread winds around the work's case, one turn per round.
// Angle around the spool = time inside the window. Data only ever adds rounds, later starts, endings and an
// outer world; the drawing grammar never changes per work.

const TAU=Math.PI*2;
export const OUTCOME_TEXT={reset:'本輪以重來結束',break:'突破循環，回到線性時間',open:'動畫止於此局'};

// Accepts the current `rounds` schema and the legacy `threads` one ({label,end:'open',spoiler}).
export function normalizeLoop(s){
 if(!s||s.kind!=='loop')return null;
 const legacy=!s.rounds&&Array.isArray(s.threads);
 const rounds=(s.rounds??s.threads??[]).map((r,i,all)=>({
  label:r.label,also:r.also??[],sub:r.sub??'',note:r.note??'',seq:Number.isFinite(r.seq)?r.seq:0,
  out:r.out??(legacy?(r.end==='open'?'break':(i<all.length-1?'reset':'open')):'reset')
 }));
 if(!rounds.length)return null;
 return {unit:s.unit??'輪',window:s.window??'',place:s.place??'',precision:s.precision??'month',
  shift:s.shift==='later'?'later':'none',rounds,before:!!s.before,outer:s.outer??null,verified:s.verified!==false};
}

// Reading round by round (stepper, ← →, the flat figure in the detail) only pays off when rounds carry their own
// introduction (`note`); a list of arc names alone is already on the spool.
export const readableLoop=loop=>!!loop&&loop.rounds.some(r=>r.note);

// Where each round starts within one turn (0..1). Only order is known for later starts, so steps are equal.
export function roundStarts(loop){
 const n=loop.rounds.length,step=loop.shift==='later'&&n>1?Math.min(.13,.6/(n-1)):0;
 return loop.rounds.map(r=>r.seq*step);
}

// Pure geometry in a local frame: x along time, y across the rail, z up; origin at the case's foot.
// rx/ry: spool radii; z0/z1: lowest and highest winding; floor: the rail's height in this frame (below 0 when the
// spool is drawn already lifted with its case); start: angle of the first turn's start
// (pick the visually left-most point of the ellipse for the camera so labels sit outside).
export function spoolGeometry(loop,{rx,ry,z0,z1,start,perTurn=40,entry=150,exit=160,rail=0,floor=0}){
 const n=loop.rounds.length,G=(z1-z0)/n,starts=roundStarts(loop);
 const P=(u,i,dz=0)=>{const a=start+u*TAU;return [rx*Math.cos(a),ry*Math.sin(a),z0+(i+u)*G+dz];};
 const arc=(u1,u2,i,dz=0)=>{const k=Math.max(2,Math.ceil(Math.abs(u2-u1)*perTurn)),out=[];for(let j=0;j<=k;j++)out.push(P(u1+(u2-u1)*j/k,i,dz));return out;};
 const tangent=(u,i)=>{const a=P(u-.002,i),b=P(u+.002,i),v=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...v);return v.map(c=>c/l);};
 const bez=(A,B,C,D,k=16)=>Array.from({length:k+1},(_,j)=>{const t=j/k,m=1-t;return [0,1,2].map(d=>m*m*m*A[d]+3*m*m*t*B[d]+3*m*t*t*C[d]+t*t*t*D[d]);});
 const rounds=loop.rounds.map((r,i)=>{
  const a=starts[i],end=r.out==='reset'?.97:r.out==='open'?.84:1;
  return {i,round:r,start:a,
   path:arc(a,1,i),                         // drawn when endings are hidden
   cut:arc(a,end,i),                        // drawn when endings are revealed
   skipped:i>0&&a>0?arc(0,a,i):null,         // time jumped over before a later start
   label:P(0,i),endAt:P(Math.min(1,end+.015),i),
   tail:r.out==='open'?[arc(end,end+.05,i),arc(end+.05,end+.1,i),arc(end+.1,end+.16,i)]:null};
 });
 // the rail flows into the first turn along its tangent
 const B=P(starts[0],0),T=tangent(starts[0],0),A=[B[0]-entry,rail,floor],k=Math.max(rx,ry)*.55;
 const entryPath=bez(A,[A[0]+k*1.2,rail,floor],[B[0]-T[0]*k,B[1]-T[1]*k,B[2]-T[2]*k],B);
 // a breaking round keeps winding until it runs along +x, then lets go down to the rail
 let exitPath=null;const last=rounds[n-1];
 if(last.round.out==='break'){
  let u=1;for(let j=0;j<perTurn;j++){const t=tangent(1+j/perTurn,n-1);if(t[0]>.97&&Math.abs(t[1])<.25){u=1+j/perTurn;break;}}
  const run=arc(1,u,n-1),E=run[run.length-1],TE=tangent(u,n-1),D=[rx+exit,rail,floor],kk=k*1.3;
  exitPath=run.concat(bez(E,[E[0]+TE[0]*kk,E[1]+TE[1]*kk,E[2]],[D[0]-kk,rail,floor],D).slice(1),[[D[0]+70,rail,floor]]);
 }
 const earlier=loop.before?[1,2,3].map(k=>arc(0,1,0,-k*G*.3)):[];
 return {G,rounds,entry:entryPath,exit:exitPath,earlier,top:z0+n*G};
}

// Left-most point on screen of an ellipse (rx,ry) for a camera turned by `turn` degrees around z.
export function leftmostAngle(rx,ry,turn){const t=turn*Math.PI/180;return Math.atan2(Math.sin(t)*ry,-Math.cos(t)*rx);}
