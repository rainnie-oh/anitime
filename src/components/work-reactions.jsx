import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';

// Counts come from /api/reactions (D1 on Sites, SQLite under the local dev server). The visitor's own choice is cached in
// localStorage only so it shows instantly; the server is the source of truth. Without the API (e.g. a static-only host)
// the control still works for the visitor, showing just their own reaction.
export const REACTIONS=[['love','❤️','喜歡'],['hype','🔥','燃'],['tears','😭','淚目'],['brain','🤯','燒腦'],['crown','👑','神作']];
const STORE='anitime-reactions',API='/api/reactions',SHOW_COUNT_FROM=3,SUMMARY=3;
// Hover intent: a short pause before opening so passing over the title on the way elsewhere doesn't expand it,
// and a grace period before closing so a slightly wobbly pointer doesn't snap it shut.
const OPEN_DELAY=120,CLOSE_DELAY=220;
function readStore(){try{return JSON.parse(localStorage.getItem(STORE))||{};}catch{return{};}}
function cacheMine(workId,key){const store=readStore();if(key)store[workId]=key;else delete store[workId];try{localStorage.setItem(STORE,JSON.stringify(store));}catch{}}
const ownCounts=mine=>Object.fromEntries(REACTIONS.map(([key])=>[key,mine===key?1:0]));
async function request(url,options){const r=await fetch(url,options);if(!r.ok||!r.headers.get('content-type')?.includes('application/json'))throw new Error('reactions '+r.status);return r.json();}
const AddIcon=()=><svg className="reaction-add" viewBox="0 0 20 20" aria-hidden="true"><path d="M16.6 8.4A6.9 6.9 0 1 1 11.6 3.3"/><path d="M7 12c.7 1 1.8 1.6 3 1.6s2.3-.6 3-1.6"/><circle cx="7.4" cy="8.4" r="1"/><circle cx="12.6" cy="8.4" r="1"/><path d="M16.2 1.6v4.8M13.8 4h4.8"/></svg>;

// One control right of the selected work's title. At rest it is a summary (or a plain add-reaction face when nobody
// has reacted); hovering grows it in place into all five emoji with their counts, and choosing one settles it back.
// Touch and keyboard open it by pressing the summary.
export function WorkReaction({workId}) {
 // counts always include the visitor's own reaction; online is null while loading, false when the API is unavailable
 const [state,setState]=useState(()=>{const mine=readStore()[workId]||null;return {mine,counts:ownCounts(mine)};}),[open,setOpen]=useState(false);
 const [online,setOnline]=useState(null);
 const {mine,counts}=state;
 const root=useRef(null),trigger=useRef(null),timer=useRef(0),settled=useRef(false),seq=useRef(0);
 useEffect(()=>{
  const abort=new AbortController(),at=seq.current;
  request(API+'?work='+encodeURIComponent(workId),{signal:abort.signal,credentials:'same-origin'})
   .then(d=>{setOnline(true);if(seq.current!==at)return;cacheMine(workId,d.mine);setState({mine:d.mine,counts:d.counts});})
   .catch(()=>{if(!abort.signal.aborted)setOnline(false);});
  return()=>abort.abort();
 },[workId]);
 const total=Object.values(counts).reduce((a,b)=>a+b,0);
 const summary=REACTIONS.filter(([key])=>counts[key]>0).sort((a,b)=>(b[0]===mine)-(a[0]===mine)||counts[b[0]]-counts[a[0]]).slice(0,SUMMARY);
 const mineName=REACTIONS.find(([key])=>key===mine)?.[2];
 // one surface behind both states: its width animates between the summary's width and the full tray's
 useLayoutEffect(()=>{const el=root.current;el.style.setProperty('--rest-w',trigger.current.offsetWidth+'px');el.style.setProperty('--open-w',el.querySelector('.reaction-tray').scrollWidth+'px');});
 function later(fn,ms){clearTimeout(timer.current);timer.current=setTimeout(fn,ms);}
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 function choose(key){
  const next=mine===key?null:key,previous=state,at=++seq.current;
  // optimistic: move the visitor's one reaction now, then take the server's counts (or roll back if it fails)
  const optimistic={...counts};if(mine)optimistic[mine]=Math.max(0,optimistic[mine]-1);if(next)optimistic[next]+=1;
  setState({mine:next,counts:optimistic});cacheMine(workId,next);
  if(online!==false)request(API,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({work:workId,reaction:next})})
   .then(d=>{if(seq.current===at){setOnline(true);setState({mine:d.mine,counts:d.counts});cacheMine(workId,d.mine);}})
   .catch(()=>{if(seq.current===at){setState(previous);cacheMine(workId,previous.mine);}});
  // settle back to rest even though the pointer is still over it; it reopens only after the pointer leaves and returns
  setOpen(false);settled.current=true;clearTimeout(timer.current);
  if(root.current.contains(document.activeElement))trigger.current.focus({preventScroll:true});
 }
 useEffect(()=>{
  if(!open)return;
  const outside=e=>{if(!root.current?.contains(e.target))setOpen(false);};
  const close=()=>setOpen(false);
  addEventListener('pointerdown',outside,true);addEventListener('wheel',close,{passive:true});
  return()=>{removeEventListener('pointerdown',outside,true);removeEventListener('wheel',close);};
 },[open]);
 function keys(e){
  // keep arrows and Escape away from the timeline's own shortcuts while the tray is in use
  if(!open)return;
  e.stopPropagation();
  if(e.key==='Escape'){setOpen(false);trigger.current.focus({preventScroll:true});}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){const items=[...root.current.querySelectorAll('.reaction-tray button')],i=items.indexOf(document.activeElement);e.preventDefault();items[i<0?0:(i+(e.key==='ArrowRight'?1:-1)+items.length)%items.length].focus();}
 }
 return <div ref={root} className={'reaction-control'+(open?' is-open':'')} onKeyDown={keys}
  onPointerEnter={e=>{if(e.pointerType==='mouse'&&!settled.current)later(()=>setOpen(true),OPEN_DELAY);}}
  onPointerLeave={e=>{settled.current=false;if(e.pointerType==='mouse')later(()=>setOpen(false),CLOSE_DELAY);}}>
  <span className="reaction-surface" aria-hidden="true"/>
  <button ref={trigger} className={'reaction-pill'+(mine?' is-mine':'')+(summary.length?'':' is-empty')} aria-expanded={open} aria-label={(mineName?'你的回應：'+mineName+'。':'回應這部作品。')+(total?total+' 人回應過':'')}
   onClick={()=>{clearTimeout(timer.current);setOpen(o=>!o);requestAnimationFrame(()=>root.current?.querySelector('.reaction-tray [aria-pressed=true],.reaction-tray button')?.focus({preventScroll:true}));}}>
   {summary.length
    ?<span className="reaction-summary" aria-hidden="true">{summary.map(([key,emoji])=><span key={key} className={'reaction-emoji'+(key===mine?' is-lit':'')}>{emoji}</span>)}</span>
    :<AddIcon/>}
   {total>=SHOW_COUNT_FROM&&<span className="reaction-total" aria-hidden="true">{total}</span>}
  </button>
  <div className="reaction-tray" role="group" aria-label="選擇回應" inert={!open||undefined}>
   {REACTIONS.map(([key,emoji,name])=>{
    const count=counts[key];
    return <button key={key} className="reaction" aria-pressed={mine===key} aria-label={name+' '+count} data-tip={name} onClick={()=>choose(key)}>
     <span className="reaction-emoji" aria-hidden="true">{emoji}</span>
     <span className="reaction-count" aria-hidden="true">{count}</span>
    </button>;
   })}
  </div>
 </div>;
}
