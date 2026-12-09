import {useState,useSyncExternalStore} from 'react';
import type {ReactElement,CSSProperties} from 'react';
import {StageBase, StageResponse, InitialData, Message} from '@chub-ai/stages-ts';
import {LoadResponse} from '@chub-ai/stages-ts/dist/types/load';
import {State, ensureStarted, generate, input, map, context, roomId, recordNotes} from './engine';
type Init = {seed:string};
type Chat = Record<string,never>;
type Config = {seed?:string};
const randomSeed=()=>String(Math.floor(Math.random()*1e12)).padStart(12,'0');
const RULES=`DUNGEON MAP STAGE: The supplied engine state is authoritative for geography, position, doors, stairs and visited rooms. The dungeon is already initialized. During character setup, do not force exploration. Do not invent exits, movement or topology, or generate another map. When movement is requested, use an explicit direction command /go N|E|S|W [1-12], /up or /down; ordinary prose cannot change coordinates. /open N and /close N modify adjacent doors. Report actual movement only. /map, /look, /recall, /note do not advance world time. Use current room notes as established environmental facts. Preserve player choice. When an ordinary environmental fact is established in the current room, optionally append [[ROOM_FACTS]]JSON array of at most 3 short factual strings[[/ROOM_FACTS]] once at the end; omit speculation and hidden information. Do not store sensitive or intimate material. Do not repeat the map in prose.\nENGINE STATE:\n`;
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
  this.state=input(this.state,userMessage.content??'').state;
  this.notify();
  return {stageDirections:RULES+(reset?'A new dungeon seed was explicitly selected in the Stage panel. Previous dungeon geography is no longer valid. Keep character identity.\n':'')+context(this.state),messageState:this.state,modifiedMessage:null,systemMessage:null,error:null,chatState:null};
 }
 async afterResponse(botMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{
  const content=botMessage.content??'';const tag=content.match(/\[\[ROOM_FACTS\]\]([\s\S]*?)\[\[\/ROOM_FACTS\]\]\s*$/);let modifiedMessage:string|null=null;
  if(tag){modifiedMessage=content.slice(0,tag.index).trimEnd();try{const notes:unknown=JSON.parse(tag[1]);if(/^(Narrative input|Moved [1-9]|Dungeon entered|Entered floor)/.test(this.state.last)&&Array.isArray(notes)&&notes.length<=3&&notes.every(x=>typeof x==='string'))this.state=recordNotes(this.state,notes);}catch{/* invalid metadata ignored */}}
  this.notify();return {stageDirections:null,messageState:this.state,modifiedMessage,systemMessage:null,error:null,chatState:null};
 }
 render():ReactElement {return <MapPanel stage={this}/>;}
}
function MapPanel({stage}:{stage:Stage}):ReactElement {
 useSyncExternalStore(stage.subscribe,stage.snapshot,stage.snapshot);
 const [draft,setDraft]=useState('');const [confirm,setConfirm]=useState<string|null>(null);
 const s=stage.viewState;
 return <div style={{background:'#171a20',color:'#e4e6eb',padding:12,fontFamily:'system-ui,sans-serif',overflow:'auto',height:'100vh',width:'100%',boxSizing:'border-box',fontSize:13}}>
  <h3 style={{margin:'0 0 12px'}}>Dungeon Map · v3</h3>
  <label style={{display:'block',marginBottom:4}}>Current seed</label>
  <input aria-label="Current seed" style={inputStyle} value={s.seed} readOnly onFocus={e=>e.currentTarget.select()}/>
  <label htmlFor="dungeon-new-seed" style={{display:'block',marginTop:10,marginBottom:4}}>New seed</label>
  <div style={{display:'flex',gap:6}}><input id="dungeon-new-seed" style={{...inputStyle,flex:1}} placeholder="Enter seed (blank = random)" maxLength={80} value={draft} onChange={e=>setDraft(e.target.value)}/><button type="button" style={buttonStyle} onClick={()=>setConfirm(draft.trim()||randomSeed())}>Generate</button></div>
  {confirm!==null&&<div role="alert" style={{marginTop:8,padding:8,border:'1px solid #907848',borderRadius:5}}><div>Generate seed <strong>{confirm}</strong>? This resets the current dungeon's exploration.</div><div style={{display:'flex',gap:6,marginTop:8}}><button type="button" style={buttonStyle} onClick={()=>{stage.queueSeed(confirm);setDraft('');setConfirm(null);}}>Confirm</button><button type="button" style={buttonStyle} onClick={()=>setConfirm(null)}>Cancel</button></div></div>}
  {stage.pendingSave&&<div style={{marginTop:8,color:'#e6c788'}}>New map generated. Saved with your next normal chat message. <button type="button" style={buttonStyle} onClick={()=>stage.cancelSeed()}>Undo</button></div>}
  <div style={{marginTop:14,borderTop:'1px solid #343b44',paddingTop:10}}>Floor {s.floor}/20 · {roomId(s)??'Corridor'} · ({s.pos.x}, {s.pos.y})</div>
  <pre style={{fontFamily:'monospace',fontSize:12,lineHeight:1.15,whiteSpace:'pre',overflow:'auto',color:'#c6d9cd'}}>{map(s,8)}</pre>
  <div style={{fontSize:11,opacity:.8}}>Ｘ player · Ｏ room · Ｄ door · ＃ closed · Ｓ stairs · ８ unseen</div><p>{s.last}</p>
  <details><summary>Optional navigation commands</summary><div>/go N|E|S|W [1–12] · /up · /down · /open N · /close N · /note text · /recall F1R1 · /map</div></details>
 </div>;
}
