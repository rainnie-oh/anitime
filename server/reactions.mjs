// Local stand-in for the Sites D1 binding so /api/reactions works under `npm run dev` and `npm start`.
// It runs the real Worker handler against a SQLite file built from the same drizzle/ migrations Sites applies.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {handleReactions} from '../worker/index.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

// Minimal D1 surface used by the worker: prepare(sql).bind(...).first()/all()/run().
export function sqliteD1(db){
 return {prepare(sql){
  const statement=db.prepare(sql);let params=[];
  const api={
   bind(...values){params=values;return api;},
   async first(){return statement.get(...params)??null;},
   async all(){return {results:statement.all(...params),success:true};},
   async run(){const r=statement.run(...params);return {success:true,meta:{changes:Number(r.changes)}};},
  };
  return api;
 }};
}

export function applyMigrations(db,dir=path.join(root,'drizzle')){
 db.exec('CREATE TABLE IF NOT EXISTS local_migrations (tag TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
 const {entries=[]}=JSON.parse(fs.readFileSync(path.join(dir,'meta/_journal.json'),'utf8'));
 const done=new Set(db.prepare('SELECT tag FROM local_migrations').all().map(r=>r.tag));
 for(const {tag} of entries){
  if(done.has(tag))continue;
  for(const sql of fs.readFileSync(path.join(dir,tag+'.sql'),'utf8').split('--> statement-breakpoint'))if(sql.trim())db.exec(sql);
  db.prepare('INSERT INTO local_migrations (tag, applied_at) VALUES (?, ?)').run(tag,Date.now());
 }
}

export function createReactions({file=path.join(root,'.cms','reactions.sqlite')}={}){
 let env;
 // node:sqlite is loaded lazily so `vite build` on older Node versions never touches it
 const ready=async()=>{
  if(env)return env;
  const {DatabaseSync}=await import('node:sqlite');
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  const db=new DatabaseSync(file);applyMigrations(db);
  return env={DB:sqliteD1(db)};
 };
 return async function reactions(req,res,next){
  if(new URL(req.url,'http://localhost').pathname!=='/api/reactions')return next();
  try{
   let body;if(!['GET','HEAD'].includes(req.method)){body='';for await(const chunk of req){body+=chunk;if(body.length>4096)break;}}
   const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')headers.set(k,v);
   const request=new Request(`http://${req.headers.host||'localhost'}${req.url}`,{method:req.method,headers,body});
   const response=await handleReactions(request,await ready());
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());
  }catch(error){console.error('reactions',error);res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'回應暫時無法使用'}));}
 };
}

export function reactionsPlugin(){return {name:'anitime-reactions',configureServer(server){server.middlewares.use(createReactions());}};}
