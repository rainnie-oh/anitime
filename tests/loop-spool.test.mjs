import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {normalizeLoop,readableLoop,roundStarts,spoolGeometry,leftmostAngle} from '../src/loop-spool.mjs';

const catalog=JSON.parse(fs.readFileSync(new URL('../src/catalog.json',import.meta.url)));
const loops=catalog.works.filter(w=>w.singularity?.kind==='loop');

test('every loop work in the catalog normalises to rounds with a known ending',()=>{
 assert.ok(loops.length>=3);
 for(const w of loops){const l=normalizeLoop(w.singularity);assert.ok(l.rounds.length>0,w.id);
  for(const r of l.rounds)assert.ok(['reset','break','open'].includes(r.out),w.id);}
});
test('legacy threads still read: the open thread becomes the breakthrough',()=>{
 const l=normalizeLoop({kind:'loop',threads:[{label:'a'},{label:'b',end:'open',spoiler:true}]});
 assert.deepEqual(l.rounds.map(r=>r.out),['reset','break']);
});
test('later starts only use order: equal steps, never past the window',()=>{
 const l=normalizeLoop({kind:'loop',shift:'later',rounds:[0,1,2,3].map(seq=>({label:String(seq),seq}))});
 const s=roundStarts(l);
 assert.equal(s[0],0);
 const steps=s.slice(1).map((v,i)=>+(v-s[i]).toFixed(6));
 assert.ok(steps.every(v=>v===steps[0]&&v>0));
 assert.ok(s.at(-1)<1);
});
test('without a later shift every round starts at the same angle',()=>{
 const l=normalizeLoop(loops.find(w=>w.id==='higurashi').singularity);
 assert.ok(roundStarts(l).every(v=>v===0));
});
test('the spool winds bottom to top and the rail enters at ground level',()=>{
 const l=normalizeLoop(loops.find(w=>w.id==='higurashi').singularity);
 const g=spoolGeometry(l,{rx:34,ry:90,z0:60,z1:240,start:leftmostAngle(34,90,-50)});
 const zs=g.rounds.map(r=>r.path[0][2]);
 assert.ok(zs.every((z,i)=>!i||z>zs[i-1]));
 assert.equal(g.entry[0][2],0);
 assert.ok(g.exit&&g.exit.at(-1)[2]===0,'a breakthrough lets go back onto the rail');
});
test('an unresolved last round has no exit back to the rail',()=>{
 const l=normalizeLoop(loops.find(w=>w.id==='umineko').singularity);
 const g=spoolGeometry(l,{rx:34,ry:90,z0:60,z1:240,start:0});
 assert.equal(g.exit,null);
 assert.ok(g.rounds.at(-1).tail);
});

test('round-by-round reading only appears when rounds carry their own introduction',()=>{
 const names=normalizeLoop({kind:'loop',rounds:[{label:'A'},{label:'B',out:'break'}]});
 assert.equal(readableLoop(names),false);
 assert.equal(readableLoop(normalizeLoop({kind:'loop',rounds:[{label:'A',note:'第一輪的介紹'},{label:'B',out:'break'}]})),true);
 assert.equal(readableLoop(null),false);
});
