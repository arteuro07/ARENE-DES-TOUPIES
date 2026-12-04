import { DurableObject } from "cloudflare:workers";
const MAX_PLAYERS=10, ARENA_RADIUS=250;
const RULES={likesCount:10,likesSeconds:5,shareSeconds:10,smallGiftCoins:10,smallGiftSeconds:25,largeGiftStep:10,largeGiftSeconds:20};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*"}});
export default { async fetch(request,env) {
 const url=new URL(request.url);
 if(request.method==="OPTIONS")return new Response(null,{headers:{"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"content-type,authorization"}});
 if(url.pathname==="/health")return json({ok:true,service:"arene-des-toupies-api",version:"0.1.0"});
 const room=env.ROOMS.get(env.ROOMS.idFromName(url.searchParams.get("room")||"main"));
 if(url.pathname==="/ws"){if(request.headers.get("Upgrade")!=="websocket")return json({error:"WebSocket upgrade required"},426);return room.fetch(request);}
 if(url.pathname==="/state"&&request.method==="GET")return room.fetch(new Request("https://room/state"));
 if(url.pathname==="/demo/join"&&request.method==="POST")return room.fetch(new Request("https://room/demo/join",{method:"POST",headers:{"content-type":"application/json"},body:await request.text()}));
 if(url.pathname==="/demo/start"&&request.method==="POST")return room.fetch(new Request("https://room/demo/start",{method:"POST"}));
 if(url.pathname==="/events"&&request.method==="POST"){
  if(!env.TIKTOK_WEBHOOK_SECRET)return json({error:"Webhook secret not configured"},503);
  if(request.headers.get("Authorization")!==`Bearer ${env.TIKTOK_WEBHOOK_SECRET}`)return json({error:"Unauthorized"},401);
  return room.fetch(new Request("https://room/events",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(await request.json())}));
 }
 return json({error:"Not found"},404);
}};
export class ArenaRoom extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.ctx=ctx;this.env=env;this.state={status:"waiting",players:[],waitingList:[],startTime:null,updatedAt:Date.now()};this.likes=new Map();this.ctx.blockConcurrencyWhile(async()=>{const s=await this.ctx.storage.get("state");if(s)this.state=s;});}
 async fetch(request){
  const path=new URL(request.url).pathname;
  if(path==="/state")return json(this.snapshot());
  if(path==="/demo/join"&&request.method==="POST"){const d=await request.json();const s=this.addPlayer({id:d.id||crypto.randomUUID(),nickname:d.nickname||"Joueur",uniqueId:d.uniqueId||d.id||crypto.randomUUID(),source:"demo"});await this.save();return json(s);}
  if(path==="/demo/start"&&request.method==="POST"){if(this.state.players.length<2)return json({error:"Il faut au moins deux joueurs."},400);this.state.status="playing";this.state.startTime=Date.now();await this.save();await this.ctx.storage.setAlarm(Date.now()+33);this.broadcast();return json(this.snapshot());}
  if(path==="/events"&&request.method==="POST"){const e=await request.json();this.handleTikTokEvent(e);await this.save();this.broadcast();return json({ok:true,state:this.snapshot()});}
  if(request.headers.get("Upgrade")==="websocket"){const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);pair[1].send(JSON.stringify({type:"state",state:this.snapshot()}));return new Response(null,{status:101,webSocket:pair[0]});}
  return json({error:"Not found"},404);
 }
 webSocketMessage(ws,msg){try{if(JSON.parse(msg).type==="ping")ws.send(JSON.stringify({type:"pong",at:Date.now()}));}catch{}}
 addPlayer(p){
  if(this.state.players.some(x=>x.uniqueId===p.uniqueId)||this.state.waitingList.some(x=>x.uniqueId===p.uniqueId))return this.snapshot();
  const n=this.state.players.length+this.state.waitingList.length;
  const q={...p,color:this.colorFor(n),x:(Math.random()-.5)*180,y:(Math.random()-.5)*180,vx:(Math.random()-.5)*90,vy:(Math.random()-.5)*90,radius:15,isAlive:true,boosts:[]};
  if(this.state.players.length<MAX_PLAYERS&&this.state.status==="waiting")this.state.players.push(q);else this.state.waitingList.push(q);
  this.broadcast();return this.snapshot();
 }
 handleTikTokEvent(e){
  const type=e.type||e.event,uid=String(e.uniqueId||e.userId||"");if(!uid)return;
  if(type==="comment"){this.addPlayer({id:String(e.userId||uid),nickname:String(e.nickname||uid).slice(0,32),uniqueId:uid,source:"tiktok"});return;}
  const p=this.state.players.find(x=>x.uniqueId===uid)||this.state.waitingList.find(x=>x.uniqueId===uid);if(!p)return;
  let seconds=0;
  if(type==="like"){const count=Math.max(1,Number(e.likeCount||e.count||1)),before=this.likes.get(uid)||0,total=before+count;this.likes.set(uid,total%RULES.likesCount);seconds=Math.floor(total/RULES.likesCount)*RULES.likesSeconds;}
  else if(type==="share")seconds=RULES.shareSeconds;
  else if(type==="gift"){const coins=Math.max(0,Number(e.coins||e.diamondCount||0));if(coins<=0)return;seconds=coins<RULES.smallGiftCoins?RULES.smallGiftSeconds:Math.floor(coins/RULES.largeGiftStep)*RULES.largeGiftSeconds;}
  if(seconds>0)p.boosts.push({id:crypto.randomUUID(),seconds,endTime:Date.now()+seconds*1000,kind:type});
 }
 tick(dt){
  if(this.state.status!=="playing")return;const now=Date.now(),alive=this.state.players.filter(p=>p.isAlive);
  for(const p of alive){p.boosts=p.boosts.filter(b=>b.endTime>now);const mult=p.boosts.length?1.25:1;p.x+=p.vx*dt*mult;p.y+=p.vy*dt*mult;p.vx*=.998;p.vy*=.998;if(Math.hypot(p.x,p.y)>ARENA_RADIUS-p.radius)p.isAlive=false;}
  const active=this.state.players.filter(p=>p.isAlive);
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){const a=active[i],b=active[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.01,min=a.radius+b.radius;if(d<min){const nx=dx/d,ny=dy/d;a.vx-=nx*55;a.vy-=ny*55;b.vx+=nx*55;b.vy+=ny*55;const o=(min-d)/2;a.x-=nx*o;a.y-=ny*o;b.x+=nx*o;b.y+=ny*o;}}
  if(active.length<=1)this.state.status="finished";this.state.updatedAt=now;
 }
 snapshot(){return structuredClone(this.state);}
 colorFor(i){return ["#ff4d6d","#4cc9f0","#ffd166","#80ed99","#c77dff","#f4a261","#00f5d4","#f72585","#b8f2e6","#e9c46a"][i%10];}
 async save(){await this.ctx.storage.put("state",this.state);}
 broadcast(){const m=JSON.stringify({type:"state",state:this.snapshot()});for(const ws of this.ctx.getWebSockets())try{ws.send(m);}catch{}}
 async alarm(){this.tick(1/30);this.broadcast();await this.save();if(this.state.status==="playing")await this.ctx.storage.setAlarm(Date.now()+33);}
}

export class ArenaRoomV2 extends ArenaRoom {}
