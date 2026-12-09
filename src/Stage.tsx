import {useState,useSyncExternalStore} from 'react';
import type {ReactElement,CSSProperties} from 'react';
import {StageBase, StageResponse, InitialData, Message} from '@chub-ai/stages-ts';
import {LoadResponse} from '@chub-ai/stages-ts/dist/types/load';
import {State, ensureStarted, generate, input, context, roomId, graphicalMap, syncNarrative, panelMovementOptions, currentChoices, movementPrompt, DIR} from './engine';
type Init = {seed:string};
type Chat = Record<string,never>;
type Config = {seed?:string};
const randomSeed=()=>String(Math.floor(Math.random()*1e12)).padStart(12,'0');
const RULES=`DUNGEON MAP STAGE: The engine is authoritative for geometry, position, doors and stairs. The player's movement input is an ATTEMPT, never a completed action. Resolve current combat, obstacles, traps and events before moving. If prevented, use STAY; if the player reaches only the mouth of the intended corridor, use the matching PASSAGE action; use ROOM only on actually reaching the next room. For requestedAction, use only that action, STAY, or its matching PASSAGE if the request was ROOM. Never take a different route on the player's behalf. Interpret other free text normally. Use only actions listed in ENGINE STATE; no invented exits or geometry. For inspection, character creation, conversation, failed movement, or ambiguity, use STAY. Describe exits naturally in prose; the Stage panel supplies movement buttons. Do not print movement codes, travel menus or ASCII maps. Put all current non-travel interaction/dialogue/combat options in the choices array, not in the visible reply. Each choice is an object with a concise label and a natural first-person player attempt as prompt. Include exactly the distinct relevant choices for the situation after this reply (zero is valid); no quota, no invented travel options, no fixed inventory or status buttons unless relevant. A choice is a suggestion, not an accomplished action. Describe the scene in prose; no duplicated action menu in visible text. The player can always type their own message. For already processed non-travel commands, narrate their result and use STAY. At the end of every reply append exactly [[MAP_UPDATE]]{"turn":TURN,"action":"STAY","choices":[{"label":"Inspect the arch","prompt":"I inspect the arch."}]}[[/MAP_UPDATE]] with actual numeric turn, the confirmed available action and actual current choices (example only). Optionally add up to three short neutral environmental facts in "notes". No arbitrary coordinates or room IDs.\nENGINE STATE:\n`;
const buttonStyle:CSSProperties={border:'1px solid #536b61',borderRadius:5,background:'#344f43',color:'#f0f3f1',padding:'8px 10px',cursor:'pointer',fontSize:12};
const inputStyle:CSSProperties={display:'block',boxSizing:'border-box',width:'100%',minWidth:0,padding:8,border:'1px solid #45505b',borderRadius:5,background:'#101418',color:'#e4e6eb',fontFamily:'monospace',fontSize:13};
export class Stage extends StageBase<Init,Chat,State,Config> {
 private state:State;
 private readonly initialSeed:string;
 private pending:State|null=null;
 private revision=0;
 private listeners=new Set<()=>void>();
 constructor(data:InitialData<Init,Chat,State,Config>){
  super(data);
  this.initialSeed=data.initState?.seed||data.messageState?.seed||data.config?.seed?.trim()||randomSeed();
  this.state=ensureStarted(data.messageState,this.initialSeed);
 }
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};};
 snapshot=()=>this.revision;
 get viewState(){return this.pending??this.state;}
 get pendingSave(){return this.pending!==null;}
 private notify(){this.revision++;for(const fn of this.listeners)fn();}
 queueSeed(seed:string){this.pending=generate(seed.trim()||randomSeed());this.notify();}
 cancelSeed(){this.pending=null;this.notify();}
 async load():Promise<Partial<LoadResponse<Init,Chat,State>>>{return {success:true,error:null,initState:{seed:this.initialSeed},chatState:null};}
 async setState(state:State):Promise<void>{this.state=ensureStarted(state,this.initialSeed);this.notify();}
 async beforePrompt(userMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{
  const reset=this.pending!==null;
  if(this.pending){this.state=this.pending;this.pending=null;}
  const result=input(this.state,userMessage.content??'');this.state=result.state;
  this.notify();
  return {stageDirections:RULES+(reset?'A new dungeon seed was explicitly selected in the Stage panel. Previous dungeon geography is no longer valid. Keep character identity.\n':'')+(result.command?'Engine already processed this input. Last result: '+this.state.last+'\nDo not apply another movement in MAP_UPDATE; use STAY.\n':'')+context(this.state),messageState:this.state,modifiedMessage:null,systemMessage:null,error:null,chatState:null};
 }
 async afterResponse(botMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{
  const result=syncNarrative(this.state,botMessage.content??'');this.state=result.state;
  this.notify();return {stageDirections:null,messageState:this.state,modifiedMessage:result.modifiedMessage,systemMessage:null,error:null,chatState:null};
 }
 render():ReactElement {return <MapPanel stage={this}/>;}
}
function MapPanel({stage}:{stage:Stage}):ReactElement {
 useSyncExternalStore(stage.subscribe,stage.snapshot,stage.snapshot);
 const [overview,setOverview]=useState(false);const [draft,setDraft]=useState('');const [confirm,setConfirm]=useState<string|null>(null);const [prepared,setPrepared]=useState<{text:string;turn:number;seed:string;copied:boolean}|null>(null);
 const s=stage.viewState;
 const movement=panelMovementOptions(s), choices=currentChoices(s);
 const prepare=async(text:string)=>{const selection={text,turn:s.turn,seed:s.seed,copied:false};setPrepared(selection);try{await navigator.clipboard.writeText(text);setPrepared(old=>old&&old.text===text&&old.turn===s.turn&&old.seed===s.seed?{...old,copied:true}:old);}catch{/* manual selection remains available */}};
 const optionStyle:CSSProperties={...buttonStyle,display:'block',width:'100%',textAlign:'left',margin:'5px 0',background:'#17384b',borderColor:'#65b3d4'};
 return <div style={{background:'#111820',color:'#f4f6f8',padding:12,fontFamily:'system-ui,sans-serif',overflow:'auto',height:'100vh',width:'100%',boxSizing:'border-box',fontSize:13}}>
  <h3 style={{margin:'0 0 12px'}}>Dungeon Map · v7</h3>
  <label style={{display:'block',marginBottom:4}}>Current seed</label>
  <input aria-label="Current seed" style={inputStyle} value={s.seed} readOnly onFocus={e=>e.currentTarget.select()}/>
  <label htmlFor="dungeon-new-seed" style={{display:'block',marginTop:10,marginBottom:4}}>New seed</label>
  <div style={{display:'flex',gap:6}}><input id="dungeon-new-seed" style={{...inputStyle,flex:1}} placeholder="Enter seed (blank = random)" maxLength={80} value={draft} onChange={e=>setDraft(e.target.value)}/><button type="button" style={buttonStyle} onClick={()=>setConfirm(draft.trim()||randomSeed())}>Generate</button></div>
  {confirm!==null&&<div role="alert" style={{marginTop:8,padding:8,border:'1px solid #907848',borderRadius:5}}><div>Generate seed <strong>{confirm}</strong>? This resets the current dungeon's exploration.</div><div style={{display:'flex',gap:6,marginTop:8}}><button type="button" style={buttonStyle} onClick={()=>{stage.queueSeed(confirm);setDraft('');setConfirm(null);}}>Confirm</button><button type="button" style={buttonStyle} onClick={()=>setConfirm(null)}>Cancel</button></div></div>}
  {stage.pendingSave&&<div style={{marginTop:8,color:'#e6c788'}}>New map generated. Saved with your next normal chat message. <button type="button" style={buttonStyle} onClick={()=>stage.cancelSeed()}>Undo</button></div>}
  <div style={{marginTop:14,borderTop:'1px solid #343b44',paddingTop:10}}>Floor {s.floor}/20 · {roomId(s)??'Corridor'} · ({s.pos.x}, {s.pos.y})</div>
  <div style={{marginTop:8,display:'flex',gap:6}}><button type="button" style={buttonStyle} onClick={()=>setOverview(false)}>Local</button><button type="button" style={buttonStyle} onClick={()=>setOverview(true)}>Explored floor</button></div>
  <MapGraphic state={s} overview={overview}/>
  <div style={{background:'#101820',padding:10,border:'1px solid #536575',borderRadius:6,marginBottom:8}}>
   <strong>Movement options</strong>
   {movement.map(o=><button key={o.code} type="button" style={optionStyle} onClick={()=>void prepare(movementPrompt(o))}>{o.label}</button>)}
   {!movement.length&&<div>No available exits.</div>}
   {choices.length>0&&<div style={{borderTop:'1px solid #536575',marginTop:10,paddingTop:10}}><strong>Actions &amp; dialogue</strong>{choices.map((o,i)=><button key={`${s.turn}:${i}`} type="button" style={{...optionStyle,background:'#344f43',borderColor:'#536b61'}} onClick={()=>void prepare(o.prompt)}>{o.label}</button>)}</div>}
   <div style={{fontSize:11,color:'#c4d2df',margin:'8px 0 0'}}>Choose an action to prepare its chat prompt. The Dungeon Master resolves the attempt.</div>
   {prepared&&prepared.seed===s.seed&&prepared.turn===s.turn&&<div style={{marginTop:8,padding:8,border:'1px solid #536575',borderRadius:5}}><div>{prepared.copied?'Prompt copied. Paste into chat and send.':'Copy the prepared prompt into chat and send.'}</div><textarea aria-label="Prepared movement prompt" readOnly value={prepared.text} onFocus={e=>e.currentTarget.select()} style={{...inputStyle,marginTop:6,resize:'vertical'}} rows={2}/><button type="button" style={{...buttonStyle,marginTop:6}} onClick={()=>setPrepared(null)}>Cancel</button></div>}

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
