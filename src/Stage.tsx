import {useState,useSyncExternalStore} from 'react';
import type {ReactElement,CSSProperties} from 'react';
import {StageBase, StageResponse, InitialData, Message} from '@chub-ai/stages-ts';
import {LoadResponse} from '@chub-ai/stages-ts/dist/types/load';
import {selectSpeaker,sendNative} from './native';
import type {SpeakerList} from './native';
import {State, ensureStarted, generate, input, context, roomId, graphicalMap, syncNarrative, panelMovementOptions, currentChoices, movementPrompt, DIR} from './engine';
type Init = {seed:string};
type Chat = Record<string,never>;
type Config = {seed?:string};
type Attempt = {text:string;player:string;bot:string;base:State;next:State;reset:boolean;directions:string;messageId:string|null;phase:'adding'|'nudging'|'waiting';applied:boolean;answered:boolean;invalid:boolean};
const sameState=(a:State,b:State)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const sameTurn=(a:State,b:State)=>a.seed===b.seed&&a.floor===b.floor&&a.turn===b.turn&&a.pos.x===b.pos.x&&a.pos.y===b.pos.y;

const randomSeed=()=>String(Math.floor(Math.random()*1e12)).padStart(12,'0');
const RULES=`DUNGEON MAP STAGE: The engine is authoritative for geometry, position, doors and stairs. The player's movement input is an ATTEMPT, never a completed action. Resolve current combat, obstacles, traps and events before moving. If prevented, use STAY; if the player reaches only the mouth of the intended corridor, use the matching PASSAGE action; use ROOM only on actually reaching the next room. For requestedAction, use only that action, STAY, or its matching PASSAGE if the request was ROOM. Never take a different route on the player's behalf. Interpret other free text normally. Use only actions listed in ENGINE STATE; no invented exits or geometry. For inspection, character creation, conversation, failed movement, or ambiguity, use STAY. Describe exits naturally in prose; the Stage panel supplies movement buttons. Do not print movement codes, travel menus or ASCII maps. Put all current non-travel interaction/dialogue/combat options in the choices array, not in the visible reply. Each choice is an object with a concise label and a natural first-person player attempt as prompt. Include exactly the distinct relevant choices for the situation after this reply (zero is valid); no quota, no invented travel options, no fixed inventory or status buttons unless relevant. A choice is a suggestion, not an accomplished action. Describe the scene in prose; no duplicated action menu in visible text. The player can always type their own message. For already processed non-travel commands, narrate their result and use STAY. Even if these instructions are repeated by the host, output only one MAP_UPDATE. At the end of every reply append exactly [[MAP_UPDATE]]{"turn":TURN,"action":"STAY","choices":[{"label":"Inspect the arch","prompt":"I inspect the arch."}]}[[/MAP_UPDATE]] with actual numeric turn, the confirmed available action and actual current choices (example only). Optionally add up to three short neutral environmental facts in "notes". No arbitrary coordinates or room IDs.\nENGINE STATE:\n`;
const buttonStyle:CSSProperties={border:'1px solid #536b61',borderRadius:5,background:'#344f43',color:'#f0f3f1',padding:'8px 10px',cursor:'pointer',fontSize:12};
const inputStyle:CSSProperties={display:'block',boxSizing:'border-box',width:'100%',minWidth:0,padding:8,border:'1px solid #45505b',borderRadius:5,background:'#101418',color:'#e4e6eb',fontFamily:'monospace',fontSize:13};
export class Stage extends StageBase<Init,Chat,State,Config> {
 private state:State;
 private readonly initialSeed:string;
 private pending:State|null=null;
 private revision=0;
 private users:SpeakerList;
 private bots:SpeakerList;
 private lastPlayer:string|null=null;
 private lastBot:string|null=null;
 private active:Attempt|null=null;
 private submitting=false;
 private status='';
 private listeners=new Set<()=>void>();
 constructor(data:InitialData<Init,Chat,State,Config>){
  super(data);
  this.users=data.users??{};this.bots=data.characters??{};
  this.initialSeed=data.initState?.seed||data.messageState?.seed||data.config?.seed?.trim()||randomSeed();
  this.state=ensureStarted(data.messageState,this.initialSeed);
 }
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};};
 snapshot=()=>this.revision;
 get viewState(){return this.pending??this.state;}
 get pendingSave(){return this.pending!==null;}
 get busy(){return this.submitting||this.active!==null;}
 get sendStatus(){return this.status;}
 get canSend(){return !!selectSpeaker(this.users,this.lastPlayer)&&!!selectSpeaker(this.bots,this.lastBot);}
 private notify(){this.revision++;for(const fn of this.listeners)fn();}
 queueSeed(seed:string){if(this.busy)return;this.pending=generate(seed.trim()||randomSeed());this.notify();}
 cancelSeed(){if(this.busy)return;this.pending=null;this.notify();}
 async load():Promise<Partial<LoadResponse<Init,Chat,State>>>{return {success:true,error:null,initState:{seed:this.initialSeed},chatState:null};}
 private directions(state:State,reset:boolean,command=false){return RULES+(reset?'A new dungeon seed was explicitly selected in the Stage panel. Previous dungeon geography is no longer valid. Keep character identity.\n':'')+(command?'Engine already processed this input. Last result: '+state.last+'\nDo not apply another movement in MAP_UPDATE; use STAY.\n':'')+context(state);}
 async submit(text:string,seed:string,turn:number){
  if(this.busy)return;
  const current=this.viewState;
  if(current.seed!==seed||current.turn!==turn||!panelMovementOptions(current).some(o=>movementPrompt(o)===text)&&!currentChoices(current).some(o=>o.prompt===text)){this.status='This action is no longer available.';this.notify();return;}
  const player=selectSpeaker(this.users,this.lastPlayer),bot=selectSpeaker(this.bots,this.lastBot);
  if(!player||!bot){this.status='Cannot identify the player and Dungeon Master. Send one normal message in this chat first.';this.notify();return;}
  const prepared=input(current,text);
  const a:Attempt={text,player,bot,base:this.state,next:prepared.state,reset:this.pending!==null,directions:this.directions(prepared.state,this.pending!==null,prepared.command),messageId:null,phase:'adding',applied:false,answered:false,invalid:false};
  this.active=a;this.submitting=true;this.status='Sending action…';this.notify();
  try{
   const result=await sendNative(this.messenger,player,bot,text,a.directions,id=>{a.messageId=id;return this.active===a&&!a.invalid&&!a.answered;},()=>{a.phase='nudging';this.status='Dungeon Master is resolving your action…';this.notify();});
   if(a.answered){if(this.active===a)this.active=null;this.status='Action resolved.';}
   else if(result.kind==='sent'&&!a.invalid&&this.active===a){a.phase='waiting';this.status='Generation requested. Waiting for the Dungeon Master… Refresh the chat if no response arrives.';}
   else {if(this.active===a)this.active=null;this.status=result.kind==='sent'?'Chat changed during generation; check the current conversation.':result.reason;}
  }finally{this.submitting=false;this.notify();}
 }
 async setState(state:State):Promise<void>{
  const next=ensureStarted(state,this.initialSeed),a=this.active;
  // The host can restore the old message while creating a new leaf. Ignore only exact base/prepared snapshots during this transaction.
  if(a&&!a.invalid&&!a.answered){
   if(sameState(next,a.base)||sameState(next,a.next)){this.notify();return;}
   a.invalid=true;this.status='Chat branch changed. Pending action cannot update this map.';
  }
  this.state=next;this.notify();
 }
 private commitAttempt(a:Attempt){if(!a.applied){this.state=a.next;a.applied=true;if(a.reset)this.pending=null;}}
 async beforePrompt(userMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{
  if(userMessage.isMain===false)return {};
  if(!userMessage.isBot){this.lastPlayer=userMessage.anonymizedId;this.lastBot=userMessage.promptForId??this.lastBot;}
  const a=this.active;
  if(a&&!a.invalid&&!a.answered){
   const matches=(!userMessage.isBot&&userMessage.anonymizedId===a.player&&(userMessage.content??'').trim()===a.text.trim())||(!!a.messageId&&userMessage.identity===a.messageId);
   // Some nudge implementations send an empty generation event rather than the last player message.
   const emptyNudge=a.phase!=='adding'&&!(userMessage.content??'').trim()&&userMessage.promptForId===a.bot;
   if(matches||emptyNudge){this.commitAttempt(a);this.notify();return {stageDirections:a.directions,messageState:this.state,modifiedMessage:null,systemMessage:null,error:null,chatState:null};}
   a.invalid=true;this.status='Another message arrived during the selected action. Check the chat.';
  }
  const reset=this.pending!==null;
  if(this.pending){this.state=this.pending;this.pending=null;}
  const result=input(this.state,userMessage.content??'');this.state=result.state;
  this.notify();
  return {stageDirections:this.directions(this.state,reset,result.command),messageState:this.state,modifiedMessage:null,systemMessage:null,error:null,chatState:null};
 }
 async afterResponse(botMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{
  if(botMessage.isMain===false)return {};
  if(botMessage.isBot)this.lastBot=botMessage.anonymizedId;
  const a=this.active;
  if(a&&a.phase!=='adding'&&botMessage.isBot&&botMessage.anonymizedId===a.bot){
   if(a.invalid){this.active=null;this.notify();return {messageState:this.state,modifiedMessage:null,stageDirections:null};}
   // Nudge directions also carry the prepared turn when the host omits BEFORE.
   if(!a.applied&&!sameTurn(this.state,a.base)){a.invalid=true;this.active=null;this.status='Chat changed; map position preserved.';this.notify();return {messageState:this.state,modifiedMessage:null,stageDirections:null};}
   this.commitAttempt(a);a.answered=true;this.active=null;this.status='Action resolved.';
  }
  const result=syncNarrative(this.state,botMessage.content??'');this.state=result.state;
  this.notify();return {stageDirections:null,messageState:this.state,modifiedMessage:result.modifiedMessage,systemMessage:null,error:null,chatState:null};
 }
 render():ReactElement {return <MapPanel stage={this}/>;}
}
function MapPanel({stage}:{stage:Stage}):ReactElement {
 useSyncExternalStore(stage.subscribe,stage.snapshot,stage.snapshot);
 const [overview,setOverview]=useState(false);const [draft,setDraft]=useState('');const [confirm,setConfirm]=useState<string|null>(null);
 const s=stage.viewState;
 const movement=panelMovementOptions(s), choices=currentChoices(s);
 const submit=(text:string)=>void stage.submit(text,s.seed,s.turn);
 const locked=stage.busy||!stage.canSend;
 const optionStyle:CSSProperties={...buttonStyle,display:'block',width:'100%',textAlign:'left',margin:'5px 0',background:'#17384b',borderColor:'#65b3d4'};
 return <div style={{background:'#111820',color:'#f4f6f8',padding:12,fontFamily:'system-ui,sans-serif',overflow:'auto',height:'100vh',width:'100%',boxSizing:'border-box',fontSize:13}}>
  <h3 style={{margin:'0 0 12px'}}>Dungeon Map · v8</h3>
  <label style={{display:'block',marginBottom:4}}>Current seed</label>
  <input aria-label="Current seed" style={inputStyle} value={s.seed} readOnly onFocus={e=>e.currentTarget.select()}/>
  <label htmlFor="dungeon-new-seed" style={{display:'block',marginTop:10,marginBottom:4}}>New seed</label>
  <div style={{display:'flex',gap:6}}><input id="dungeon-new-seed" style={{...inputStyle,flex:1}} placeholder="Enter seed (blank = random)" maxLength={80} value={draft} onChange={e=>setDraft(e.target.value)}/><button type="button" style={buttonStyle} disabled={stage.busy} onClick={()=>setConfirm(draft.trim()||randomSeed())}>Generate</button></div>
  {confirm!==null&&<div role="alert" style={{marginTop:8,padding:8,border:'1px solid #907848',borderRadius:5}}><div>Generate seed <strong>{confirm}</strong>? This resets the current dungeon's exploration.</div><div style={{display:'flex',gap:6,marginTop:8}}><button type="button" style={buttonStyle} disabled={stage.busy} onClick={()=>{stage.queueSeed(confirm);setDraft('');setConfirm(null);}}>Confirm</button><button type="button" style={buttonStyle} onClick={()=>setConfirm(null)}>Cancel</button></div></div>}
  {stage.pendingSave&&<div style={{marginTop:8,color:'#e6c788'}}>New map generated. Saved with your next normal chat message. <button type="button" style={buttonStyle} disabled={stage.busy} onClick={()=>stage.cancelSeed()}>Undo</button></div>}
  <div style={{marginTop:14,borderTop:'1px solid #343b44',paddingTop:10}}>Floor {s.floor}/20 · {roomId(s)??'Corridor'} · ({s.pos.x}, {s.pos.y})</div>
  <div style={{marginTop:8,display:'flex',gap:6}}><button type="button" style={buttonStyle} onClick={()=>setOverview(false)}>Local</button><button type="button" style={buttonStyle} onClick={()=>setOverview(true)}>Explored floor</button></div>
  <MapGraphic state={s} overview={overview}/>
  <div style={{background:'#101820',padding:10,border:'1px solid #536575',borderRadius:6,marginBottom:8}}>
   <strong>Movement options</strong>
   {movement.map(o=><button key={o.code} type="button" disabled={locked} style={{...optionStyle,opacity:locked?0.55:1,cursor:locked?'default':'pointer'}} onClick={()=>submit(movementPrompt(o))}>{o.label}</button>)}
   {!movement.length&&<div>No available exits.</div>}
   {choices.length>0&&<div style={{borderTop:'1px solid #536575',marginTop:10,paddingTop:10}}><strong>Actions &amp; dialogue</strong>{choices.map((o,i)=><button key={`${s.turn}:${i}`} type="button" disabled={locked} style={{...optionStyle,background:'#344f43',borderColor:'#536b61',opacity:locked?0.55:1,cursor:locked?'default':'pointer'}} onClick={()=>submit(o.prompt)}>{o.label}</button>)}</div>}
   <div style={{fontSize:11,color:'#c4d2df',margin:'8px 0 0'}}>{!stage.canSend?'Send a normal chat message first to identify the player and Dungeon Master.':stage.busy?'Action in progress. Do not send another message until the Dungeon Master replies.':'Click an action to send it directly to the chat. The Dungeon Master resolves the attempt.'}</div>
   {stage.sendStatus&&<div role="status" style={{marginTop:8,padding:8,border:'1px solid #536575',borderRadius:5,color:'#e6c788'}}>{stage.sendStatus}</div>}

  </div>
  <div style={{fontSize:12,background:'#101820',color:'#e8edf2',padding:8,borderRadius:6}}>Gold = player · Green = room · Gray = passage · Blue = stairs · Brown = door</div>
  <p style={{background:'#101820',color:'#e8edf2',padding:8,borderRadius:6}}>{s.last}</p>
 </div>;
}

function MapGraphic({state,overview}:{state:State;overview:boolean}):ReactElement{
 const m=graphicalMap(state,overview),u=24,w=m.width*u,h=m.height*u;
 const x=(v:number)=>(v-m.x)*u,y=(v:number)=>(v-m.y)*u;
 const cells=new Set(m.tiles.map(t=>`${t.x},${t.y}`));
 const options=panelMovementOptions(state);
 const labels=Array.from(new Set(options.map(o=>o.dir??o.code))).map(group=>{
  const os=options.filter(o=>(o.dir??o.code)===group),o=os[0];
  const d=o.dir?DIR[o.dir]:{x:0,y:-1};
  const text=o.dir?({N:'North',E:'East',S:'South',W:'West'}[o.dir]):o.code==='UP'?'Up':'Down',width=Math.max(29,text.length*6.4+12);
  return {text,width,px:Math.min(w-width/2-3,Math.max(width/2+3,x(o.anchor.x)+u/2+d.x*21)),py:Math.min(h-13,Math.max(13,y(o.anchor.y)+u/2+d.y*21)),ax:x(o.anchor.x)+u/2,ay:y(o.anchor.y)+u/2};
 });
 return <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Dungeon floor ${state.floor}, player at ${state.pos.x}, ${state.pos.y}`} style={{display:'block',margin:'10px 0',maxHeight:480,border:'1px solid #536575',borderRadius:8,background:'#0a1018'}}>
  <rect x={0} y={0} width={w} height={h} fill="#0a1018"/>
  {m.tiles.map(t=><g key={`${t.x},${t.y}`}>
   <rect x={x(t.x)} y={y(t.y)} width={u} height={u} fill={t.tile==='Ｄ'?(t.closed?'#a95b46':'#d7a563'):t.tile==='Ｓ'?'#417db5':t.room?'#527a66':'#677684'}/>
   <rect x={x(t.x)+1} y={y(t.y)+1} width={u-2} height={u-2} fill="none" stroke="#c5d5db" strokeOpacity="0.13"/>
   {[[0,-1],[1,0],[0,1],[-1,0]].map(([dx,dy],i)=>!cells.has(`${t.x+dx},${t.y+dy}`)?<line key={i} x1={x(t.x)+(dx===1?u:0)} y1={y(t.y)+(dy===1?u:0)} x2={x(t.x)+(dy!==0?u:dx===1?u:0)} y2={y(t.y)+(dx!==0?u:dy===1?u:0)} stroke="#b6c6d0" strokeWidth={2}/>:null)}
   {t.tile==='Ｄ'&&<path d={`M${x(t.x)+6} ${y(t.y)+5}h12v14h-12z`} fill="none" stroke="#17202a" strokeWidth={2}/>}
   {t.tile==='Ｓ'&&<path d={`M${x(t.x)+5} ${y(t.y)+6}h14m-14 6h14m-14 6h14`} stroke="#eff6ff" strokeWidth={2}/>}
  </g>)}
  <circle cx={x(state.pos.x)+u/2} cy={y(state.pos.y)+u/2} r={9} fill="#ffd66b" stroke="#171c22" strokeWidth={2}/>
  <circle cx={x(state.pos.x)+u/2} cy={y(state.pos.y)+u/2} r={3} fill="#382c13"/>
  {labels.map(label=><g key={label.text}>
   <line x1={label.ax} y1={label.ay} x2={label.px} y2={label.py} stroke="#83d6f5" strokeWidth={1.5}/>
   <rect x={label.px-label.width/2} y={label.py-9} width={label.width} height={18} rx={4} fill="#17384b" stroke="#83d6f5" strokeWidth={1}/>
   <text x={label.px} y={label.py+4} fontFamily="system-ui,sans-serif" fontSize={10} fontWeight="bold" textAnchor="middle" fill="#effaff">{label.text}</text>
  </g>)}
  <text x={9} y={17} fill="#e2e8f0" fontSize={12} fontWeight="bold">N ↑</text>
 </svg>;
}
