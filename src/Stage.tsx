import {ReactElement} from 'react';
import {StageBase, StageResponse, InitialData, Message} from '@chub-ai/stages-ts';
import {LoadResponse} from '@chub-ai/stages-ts/dist/types/load';
import {State, fresh, input, map, context, roomId, recordNotes} from './engine';
type Init = {seed:string};
type Chat = Record<string,never>;
type Config = {seed?:string};
const randomSeed=()=>String(Math.floor(Math.random()*1e12));
const RULES=`DUNGEON MAP STAGE: for ordinary fantasy exploration, the supplied engine state is authoritative for geography, position, doors, stairs and visited rooms. Do not draw another map or invent exits, movement or topology. Use /start [seed] after character setup. For movement, suggest /go N|E|S|W [1-12], /up, /down; ordinary prose cannot change coordinates. /open N and /close N modify adjacent doors. Report actual movement only. /map, /look, /recall, /note are read-only with respect to world time. Use current room notes as established environmental facts. Preserve player choice. When an ordinary environmental fact is established in the current room, optionally append [[ROOM_FACTS]]JSON array of at most 3 short factual strings[[/ROOM_FACTS]] once at the end; omit speculation and hidden information. Do not store sensitive or intimate material. Do not repeat the map in prose.\nENGINE STATE:\n`;
export class Stage extends StageBase<Init,Chat,State,Config> {
 private state:State;
 private seed:string;
 constructor(data:InitialData<Init,Chat,State,Config>){super(data);this.seed=data.initState?.seed??data.config?.seed??randomSeed();this.state=data.messageState?.v===1?data.messageState:fresh(this.seed);}
 async load():Promise<Partial<LoadResponse<Init,Chat,State>>>{return {success:true,error:null,initState:{seed:this.seed},chatState:null};}
 async setState(state:State):Promise<void>{this.state=state?.v===1?state:fresh(this.seed);}
 async beforePrompt(userMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{this.state=input(this.state,userMessage.content??'').state;return {stageDirections:RULES+context(this.state),messageState:this.state,modifiedMessage:null,systemMessage:null,error:null,chatState:null};}
 async afterResponse(botMessage:Message):Promise<Partial<StageResponse<Chat,State>>>{const content=botMessage.content??'';const tag=content.match(/\[\[ROOM_FACTS\]\]([\s\S]*?)\[\[\/ROOM_FACTS\]\]\s*$/);let modifiedMessage:string|null=null;if(tag){modifiedMessage=content.slice(0,tag.index).trimEnd();try{const notes:unknown=JSON.parse(tag[1]);if(/^(Narrative input|Moved [1-9]|Dungeon entered|Entered floor)/.test(this.state.last)&&Array.isArray(notes)&&notes.length<=3&&notes.every(x=>typeof x==='string'))this.state=recordNotes(this.state,notes);}catch{/* invalid metadata ignored */}}return {stageDirections:null,messageState:this.state,modifiedMessage,systemMessage:null,error:null,chatState:null};}
 render():ReactElement {const s=this.state;return <div style={{background:'#171a20',color:'#e4e6eb',padding:12,fontFamily:'system-ui,sans-serif',overflow:'auto',height:'100%',boxSizing:'border-box'}}><h3 style={{margin:'0 0 8px'}}>Dungeon Map · v1</h3><div>{s.started?`Floor ${s.floor}/20 · ${roomId(s)??'Corridor'} · (${s.pos.x}, ${s.pos.y})`:'Character setup — /start [seed]'}</div><pre style={{fontFamily:'monospace',fontSize:12,lineHeight:1.15,whiteSpace:'pre',overflow:'auto',color:'#c6d9cd'}}>{map(s,8)}</pre><div style={{fontSize:12,opacity:.8}}>Ｘ player · Ｏ room · Ｄ door · ＃ closed · Ｓ stairs · ８ unseen</div><p>{s.last}</p><details><summary>Commands</summary><div>/start [seed] · /go N|E|S|W [1–12] · /up · /down · /open N · /close N · /note text · /recall F1R1 · /map</div></details></div>;}
}
