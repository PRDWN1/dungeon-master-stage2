// Deterministic fantasy dungeon map engine.
export type Dir = 'N'|'E'|'S'|'W';
export type Pos = {x:number;y:number};
export type Tile = 'Ｏ'|'－'|'｜'|'＋'|'Ｄ'|'Ｓ';
export type Room = {id:string;center:Pos;tiles:string[]};
export type Layout = {tiles:Record<string,Tile>;rooms:Room[];roomAt:Record<string,string>;up:Pos;down:Pos};
export type FloorState = {seen:Record<string,true>;visited:Record<string,true>;doors:Record<string,'open'|'closed'>;notes:Record<string,string[]>};
export type NarrativeChoice = {label:string;prompt:string};
export type State = {v:1;seed:string;started:boolean;floor:number;pos:Pos;floors:Record<string,FloorState>;turn:number;last:string;requestedAction?:string;choices?:NarrativeChoice[];choicesTurn?:number};
export const DIR:Record<Dir,Pos>={N:{x:0,y:-1},E:{x:1,y:0},S:{x:0,y:1},W:{x:-1,y:0}};
const dirs:Dir[]=['N','E','S','W'];
const key=(p:Pos)=>`${p.x},${p.y}`;
const add=(a:Pos,b:Pos):Pos=>({x:a.x+b.x,y:a.y+b.y});
const same=(a:Pos,b:Pos)=>a.x===b.x&&a.y===b.y;
const clone=<T>(s:T):T=>JSON.parse(JSON.stringify(s)) as T;
function rng(seed:string):()=>number {let h=2166136261;for(const c of seed){h=Math.imul(h^c.charCodeAt(0),16777619);}return ()=>{h=(h+0x6D2B79F5)|0;let t=Math.imul(h^(h>>>15),1|h);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}
export function layout(seed:string,floor:number):Layout {
 if(!Number.isInteger(floor)||floor<1||floor>20) throw Error('Invalid floor');
 const rand=rng(seed+'|floor|'+floor);const cols=6,rows=8,n=cols*rows;
 const tiles:Layout['tiles']={},roomAt:Layout['roomAt']={},rooms:Room[]=[];
 for(let i=0;i<n;i++) {const center={x:3+8*(i%cols),y:3+8*Math.floor(i/cols)}, rx=rand()<.5?1:2,ry=rand()<.5?1:2;const room:Room={id:`F${floor}R${i+1}`,center,tiles:[]};for(let y=center.y-ry;y<=center.y+ry;y++)for(let x=center.x-rx;x<=center.x+rx;x++){const k=key({x,y});tiles[k]='Ｏ';roomAt[k]=room.id;room.tiles.push(k);}rooms.push(room);}
 const neighbors=(i:number)=>[i%cols>0?i-1:-1,i%cols<cols-1?i+1:-1,i>=cols?i-cols:-1,i<n-cols?i+cols:-1].filter(j=>j>=0);
 const edges=new Set<string>(); const edge=(a:number,b:number)=>`${Math.min(a,b)}:${Math.max(a,b)}`;
 const visited=new Set([0]), stack=[0];while(stack.length){const a=stack[stack.length-1],ns=neighbors(a).filter(b=>!visited.has(b));if(!ns.length){stack.pop();continue;}const b=ns[Math.floor(rand()*ns.length)];visited.add(b);stack.push(b);edges.add(edge(a,b));}
 for(let a=0;a<n;a++)for(const b of neighbors(a))if(a<b&&!edges.has(edge(a,b))&&rand()<.16)edges.add(edge(a,b));
 for(const e of edges){const [a,b]=e.split(':').map(Number),from=rooms[a].center,to=rooms[b].center;const step={x:Math.sign(to.x-from.x),y:Math.sign(to.y-from.y)};let p=add(from,step);const middle={x:(from.x+to.x)/2,y:(from.y+to.y)/2};const door=rand()<.22;while(!same(p,to)){const k=key(p);if(!tiles[k])tiles[k]=door&&same(p,middle)?'Ｄ':step.x?'－':'｜';p=add(p,step);}}
 const up=rooms[0].center,down=rooms[n-1].center;if(floor>1)tiles[key(up)]='Ｓ';if(floor<20)tiles[key(down)]='Ｓ';return {tiles,rooms,roomAt,up,down};
}
const floorState=():FloorState=>({seen:{},visited:{},doors:{},notes:{}});
export function fresh(seed:string):State{return {v:1,seed:seed.slice(0,80),started:false,floor:1,pos:{x:3,y:3},floors:{},turn:0,last:'Create a character, then /start [seed].'};}
function current(s:State):FloorState{return s.floors[String(s.floor)]??(s.floors[String(s.floor)]=floorState());}
function reveal(s:State,l:Layout){const f=current(s),p=s.pos,k=key(p),r=l.roomAt[k];f.seen[k]=true;if(r){f.visited[r]=true;const room=l.rooms.find(x=>x.id===r)!;for(const t of room.tiles){f.seen[t]=true;const [x,y]=t.split(',').map(Number);for(const d of dirs){const n=key(add({x,y},DIR[d]));if(l.tiles[n])f.seen[n]=true;}}}for(const d of dirs){const n=key(add(p,DIR[d]));if(l.tiles[n])f.seen[n]=true;}}
export function passable(s:State,l:Layout,p:Pos):boolean {const k=key(p);return !!l.tiles[k]&&(l.tiles[k]!=='Ｄ'||s.floors[String(s.floor)]?.doors[k]!=='closed');}
export function begin(s:State,seed?:string):State {if(s.started)return {...s,last:'Already started; seed cannot change.'};const t=fresh(seed?.trim()||s.seed);t.started=true;const l=layout(t.seed,1);t.pos={...l.up};reveal(t,l);t.last='Dungeon entered.';return t;}
// Initialize new or legacy unstarted snapshots, without resetting explored maps.
export function ensureStarted(saved:State|null|undefined,seed:string):State {return saved?.v===1?(saved.started?saved:begin(saved)):begin(fresh(seed));}
export function generate(seed:string):State {return begin(fresh(seed.trim()));}
export function move(s:State,d:Dir,steps=1):State {const t=clone(s);if(!t.started)return {...t,last:'Use /start first.'};if(!dirs.includes(d)||!Number.isInteger(steps)||steps<1||steps>12)return {...t,last:'Invalid direction or step count (1–12).'};const l=layout(t.seed,t.floor);let moved=0;for(let i=0;i<steps;i++){const p=add(t.pos,DIR[d]);if(!passable(t,l,p))break;t.pos=p;moved++;reveal(t,l);}t.last=`Moved ${moved}/${steps} tile(s) ${d}.`+(moved<steps?' Route blocked.':'');return t;}
export function stairs(s:State,d:'up'|'down'):State {const t=clone(s);if(!t.started)return {...t,last:'Use /start first.'};const l=layout(t.seed,t.floor);const target=d==='up'?t.floor-1:t.floor+1;if(target<1||target>20||!same(t.pos,d==='up'?l.up:l.down))return {...t,last:'No matching stairs at current position.'};t.floor=target;const next=layout(t.seed,target);t.pos={...(d==='up'?next.down:next.up)};reveal(t,next);t.last=`Entered floor ${target}.`;return t;}
export function door(s:State,d:Dir,open:boolean):State{const t=clone(s);if(!t.started)return {...t,last:'Use /start first.'};const l=layout(t.seed,t.floor),k=key(add(t.pos,DIR[d]));if(l.tiles[k]!=='Ｄ')return {...t,last:'No adjacent door in that direction.'};current(t).doors[k]=open?'open':'closed';t.last=`Door ${open?'opened':'closed'} at ${k}.`;return t;}
export function roomId(s:State):string|null{return s.started?layout(s.seed,s.floor).roomAt[key(s.pos)]??null:null;}
function compact(s:string):string{return s.replace(/\s+/g,' ').trim().slice(0,180);}
export function recordNotes(s:State,notes:string[]):State {const t=clone(s),id=roomId(t);if(!id)return t;const list=current(t).notes[id]??[];for(const v of notes.slice(0,3)){const n=compact(v);if(n&&!list.includes(n)&&list.length<12)list.push(n);}current(t).notes[id]=list;return t;}
export function map(s:State,radius=10):string {if(!s.started)return 'Not started';const l=layout(s.seed,s.floor),f=s.floors[String(s.floor)];radius=Math.max(2,Math.min(32,radius));const lines:string[]=[];for(let y=s.pos.y-radius;y<=s.pos.y+radius;y++){let line='';for(let x=s.pos.x-radius;x<=s.pos.x+radius;x++){const k=key({x,y});line+=x===s.pos.x&&y===s.pos.y?'Ｘ':!f?.seen[k]?'８':l.tiles[k]==='Ｄ'&&f.doors[k]==='closed'?'＃':l.tiles[k]??'８';}lines.push(line);}return lines.join('\n');}
const direction=(v:string):Dir|undefined=>({N:'N',NORTH:'N',E:'E',EAST:'E',S:'S',SOUTH:'S',W:'W',WEST:'W'} as Record<string,Dir>)[v.toUpperCase()];
export function input(state:State,message:string):{state:State;command:boolean}{let s=clone(state);s.turn++;delete s.requestedAction;delete s.choices;delete s.choicesTurn;s.last='Narrative input; no engine movement or state change.';const text=message.trim();
 const selection=text.match(/^(?:MOVE\s+)?([NESW][12]|UP|DOWN)$/i);
 const options=movementOptions(s);
 const option=selection?options.find(o=>o.code===selection[1].toUpperCase()):options.find(o=>movementPrompt(o).toLowerCase()===text.toLowerCase());
 if(option){s.requestedAction=option.action;return {state:s,command:false};}
 if(selection||isMovementPrompt(text)){s.requestedAction='STAY';s.last='Narrative input; requested route unavailable. Position preserved.';return {state:s,command:false};}
 // Old travel commands must also be adjudicated by the DM, never move first.
 if(/^\/(?:go|up|down)(?:\s|$)/i.test(text)||/^(?:GO|RETURN) (?:NORTH|EAST|SOUTH|WEST)$/i.test(text))return {state:s,command:false};
 const m=text.match(/^\/(\w+)(?:\s+([\s\S]*))?$/);const shortcut=text.match(/^(?:GO|RETURN) (NORTH|EAST|SOUTH|WEST)$/i);if(!m&&!shortcut)return {state:s,command:false};const cmd=shortcut?'go':m![1].toLowerCase(),arg=shortcut?shortcut[1]:m![2]??'',parts=arg.trim().split(/\s+/);const d=direction(parts[0]??'');
 switch(cmd){case 'start':s=begin(s,arg);s.turn=state.turn+1;break;case 'go':s=d?move(s,d,parts[1]===undefined?1:Number(parts[1])):{...s,last:'Usage: /go N|E|S|W [1–12]'};break;case 'up':case 'down':s=stairs(s,cmd);break;case 'open':case 'close':s=d?door(s,d,cmd==='open'):{...s,last:'Specify adjacent direction.'};break;case 'note':s=recordNotes(s,[arg]);s.last=roomId(s)?'Room note recorded (maximum 12 per room).':'No current room.';break;case 'recall':{const id=arg.trim().toUpperCase(),match=id.match(/^F(\d+)R(\d+)$/),f=match?s.floors[match[1]]:undefined;s.last=f?.visited[id]?`${id}: ${(f.notes[id]??[]).join(' | ')||'Visited; no notes.'}`:'Room not previously visited.';break;}case 'map':case 'look':s.last=`${cmd} requested; no world time advancement required.`;break;default:s.last='Unknown command. /start /go /up /down /open /close /note /recall /map /look';}
 return {state:s,command:true};}
export function context(s:State):string {if(!s.started)return `Dungeon Stage not started. Complete character creation, then ask for /start [optional seed]. Do not invent a dungeon map yet. Last command: ${s.last}`;const l=layout(s.seed,s.floor),id=roomId(s),f=s.floors[String(s.floor)],known=Object.keys(f.visited),notes=id?f.notes[id]??[]:[],adj=dirs.filter(d=>passable(s,l,add(s.pos,DIR[d])));return JSON.stringify({seed:s.seed,floor:s.floor,pos:s.pos,room:id,adjacentTiles:adj,closedDoors:dirs.filter(d=>{const k=key(add(s.pos,DIR[d]));return l.tiles[k]==='Ｄ'&&f.doors[k]==='closed'}),stairs:same(s.pos,l.up)&&s.floor>1?'up':same(s.pos,l.down)&&s.floor<20?'down':null,visited:known.length,roomNotes:notes,last:s.last,turn:s.turn,requestedAction:s.requestedAction,actions:availableActions(s),movement:movementOptions(s).map(o=>({code:o.code,action:o.action,label:o.label}))});}

// A named route is derived from the fixed geometry, never from model-supplied coordinates.
export type Route={id:string;dir:Dir;to:'passage'|'room';path:Pos[]};
export function routes(s:State):Route[]{
 if(!s.started)return [];
 const l=layout(s.seed,s.floor),id=l.roomAt[key(s.pos)],r=l.rooms.find(x=>x.id===id),out:Route[]=[];
 for(const d of dirs){
  const path:Pos[]=[];let p={...s.pos};
  // Within a rectangular room, align with the fixed corridor axis.
  if(r){const axis:Dir=d==='N'||d==='S'?(p.x<r.center.x?'E':'W'):(p.y<r.center.y?'S':'N');
   while((d==='N'||d==='S'?p.x!==r.center.x:p.y!==r.center.y)){p=add(p,DIR[axis]);if(!passable(s,l,p))break;path.push(p);}
  }
  let passage=false;
  for(let n=0;n<16;n++){
   const next=add(p,DIR[d]);if(!passable(s,l,next))break;
   p=next;path.push(p);const nextId=l.roomAt[key(p)];
   if(!nextId&&!passage&&id){out.push({id:`${d}_PASSAGE`,dir:d,to:'passage',path:path.slice()});passage=true;}
   if(nextId&&nextId!==id){const target=l.rooms.find(x=>x.id===nextId)!;if(same(p,target.center)){out.push({id:`${d}_ROOM`,dir:d,to:'room',path:path.slice()});break;}}
  }
 }
 return out;
}
export function availableActions(s:State):string[]{
 const l=layout(s.seed,s.floor),a=routes(s).map(r=>r.id);
 if(s.floor>1&&same(s.pos,l.up))a.push('UP');if(s.floor<20&&same(s.pos,l.down))a.push('DOWN');
 for(const d of dirs){const k=key(add(s.pos,DIR[d]));if(l.tiles[k]==='Ｄ')a.push(`${s.floors[String(s.floor)]?.doors[k]==='closed'?'OPEN':'CLOSE'}_${d}`);}
 return a;
}
export type MovementOption={code:string;action:string;label:string;anchor:Pos;dir:Dir|null};
const compass:Record<Dir,string>={N:'North',E:'East',S:'South',W:'West'};
export function movementOptions(s:State):MovementOption[]{
 if(!s.started)return [];
 const l=layout(s.seed,s.floor),seen=s.floors[String(s.floor)]?.seen??{},id=roomId(s);
 const rs=routes(s),out:MovementOption[]=[];
 for(const r of rs){
  // Use the first known exit tile, not the unseen destination room.
  const anchor=r.path.find(p=>seen[key(p)]&&(id?l.roomAt[key(p)]!==id:true));
  if(!anchor)continue;
  out.push({code:r.dir+(r.to==='passage'?'1':'2'),action:r.id,label:`${compass[r.dir]} — ${r.to==='passage'?'corridor entrance':'next room'}`,anchor,dir:r.dir});
 }
 if(s.floor>1&&same(s.pos,l.up))out.push({code:'UP',action:'UP',label:'Ascend stairs',anchor:s.pos,dir:null});
 if(s.floor<20&&same(s.pos,l.down))out.push({code:'DOWN',action:'DOWN',label:'Descend stairs',anchor:s.pos,dir:null});
 return out;
}
// One visible button per exit direction; full-room attempts can stop in the passage.
export function panelMovementOptions(s:State):MovementOption[]{
 const byExit=new Map<string,MovementOption>();
 for(const o of movementOptions(s)){
  const key=o.dir??o.code;
  if(!byExit.has(key)||o.action.endsWith('_ROOM'))byExit.set(key,o);
 }
 return [...byExit.values()].map(o=>({...o,label:o.dir?`Explore ${compass[o.dir].toLowerCase()} exit`:o.label}));
}
// Never invent or keep actions from an earlier response. These are suggestions, not game state.
export function currentChoices(s:State):NarrativeChoice[]{return s.choicesTurn===s.turn?s.choices??[]:[];}
export function validateChoices(s:State,value:unknown):NarrativeChoice[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>(),out:NarrativeChoice[]=[];
 for(const entry of value.slice(0,32)){
  if(!entry||typeof entry!=='object'||Array.isArray(entry))continue;
  const {label,prompt}=entry as Record<string,unknown>;
  if(typeof label!=='string'||typeof prompt!=='string')continue;
  const l=label.replace(/\s+/g,' ').trim(),p=prompt.replace(/\s+/g,' ').trim();
  if(!l||!p||l.length>100||p.length>360||/[<>]|\[\[|\]\]/.test(l+p)||p.startsWith('/'))continue;
  if(isMovementPrompt(p)||/^(?:MOVE\s+)?(?:[NESW][12]|UP|DOWN)$/i.test(p)||movementOptions(s).some(o=>o.label.toLowerCase()===l.toLowerCase())||panelMovementOptions(s).some(o=>o.label.toLowerCase()===l.toLowerCase()))continue;
  const lk=l.toLowerCase(),pk=p.toLowerCase();if(seen.has('l:'+lk)||seen.has('p:'+pk))continue;
  seen.add('l:'+lk);seen.add('p:'+pk);out.push({label:l,prompt:p});
 }
 return out;
}
// Recognize old copied prompts even when their route is no longer available.
function isMovementPrompt(text:string):boolean {
 return /^I attempt to (?:enter the (?:northern|eastern|southern|western) passage|enter the next room to the (?:north|east|south|west)|(?:ascend|descend) the stairs)\.$/i.test(text);
}
// A movement button prepares ordinary prose, not a pre-authorized movement.
export function movementPrompt(o:MovementOption):string {
 if(o.action==='UP')return 'I attempt to ascend the stairs.';
 if(o.action==='DOWN')return 'I attempt to descend the stairs.';
 const d=o.dir?compass[o.dir].toLowerCase():'';
 return o.action.endsWith('_PASSAGE')?`I attempt to enter the ${d}ern passage.`:`I attempt to enter the next room to the ${d}.`;
}
export function requestedActionAllowed(s:State,action:unknown):boolean {
 const r=s.requestedAction;
 if(!r||action==='STAY'||action===r)return true;
 // A room-bound attempt may end at the mouth of that same corridor.
 return r.endsWith('_ROOM')&&action===r.replace('_ROOM','_PASSAGE')&&availableActions(s).includes(action as string);
}
export function applyNarrativeAction(s:State,action:unknown):State{
 if(action==='STAY')return {...s,last:'No spatial change.'};
 if(typeof action!=='string'||!availableActions(s).includes(action))return {...s,last:'Map update rejected: unavailable action. Position preserved.'};
 if(action==='UP'||action==='DOWN')return stairs(s,action==='UP'?'up':'down');
 const doorAction=action.match(/^(OPEN|CLOSE)_([NESW])$/);if(doorAction)return door(s,doorAction[2] as Dir,doorAction[1]==='OPEN');
 const r=routes(s).find(x=>x.id===action)!;const t=clone(s),l=layout(t.seed,t.floor);
 for(const p of r.path){if(!passable(t,l,p)||Math.abs(p.x-t.pos.x)+Math.abs(p.y-t.pos.y)!==1)return {...s,last:'Map update rejected: blocked route.'};t.pos={...p};reveal(t,l);}
 t.last=`Moved ${r.dir} to ${r.to==='room'?(roomId(t)??'room'):'passage'}.`;return t;
}
// Only an explicit, turn-bound suffix from the model may move the engine.
export function syncNarrative(s:State,content:string):{state:State;modifiedMessage:string|null}{
 const tags=[...content.matchAll(/\[\[MAP_UPDATE\]\]([\s\S]*?)\[\[\/MAP_UPDATE\]\]/g)];
 const narrative=s.last.startsWith('Narrative input');
 if(!tags.length)return {state:narrative?{...s,last:'No map update received from AI; position preserved.'}:s,modifiedMessage:null};
 const visible=content.replace(/\[\[MAP_UPDATE\]\][\s\S]*?\[\[\/MAP_UPDATE\]\]/g,'').trim();let t=s;
 try{if(tags.length!==1)throw Error('multiple updates');const u:unknown=JSON.parse(tags[0][1]);if(!u||typeof u!=='object'||Array.isArray(u))throw Error('invalid');const v=u as Record<string,unknown>;
  if(v.turn!==s.turn)throw Error('wrong turn');
  if(s.choicesTurn===s.turn)return {state:s,modifiedMessage:visible||null};
  if(narrative)t=requestedActionAllowed(s,v.action)?applyNarrativeAction(s,v.action):{...s,last:'Map update rejected: action differs from requested route. Position preserved.'};
  // Preserve v3 environmental room memory; never move twice after a manual command.
  if(!t.last.startsWith('Map update rejected')&&(narrative||/^(Moved [1-9]|Entered floor|Dungeon entered)/.test(t.last))&&Array.isArray(v.notes)&&v.notes.length<=3&&v.notes.every(x=>typeof x==='string'))t=recordNotes(t,v.notes);
  t={...t,choicesTurn:s.turn,choices:validateChoices(t,v.choices)};
 }catch{if(narrative)t={...s,last:'Invalid map update; position preserved.'};}
 return {state:t,modifiedMessage:visible||null};
}
export type VisibleTile={x:number;y:number;tile:Tile;closed:boolean;room:string|null};
export function graphicalMap(s:State,overview=false):{x:number;y:number;width:number;height:number;tiles:VisibleTile[]}{
 const l=layout(s.seed,s.floor),f=s.floors[String(s.floor)];
 const all=Object.keys(f?.seen??{}).filter(k=>!!l.tiles[k]).map(k=>{const [x,y]=k.split(',').map(Number);return{x,y,tile:l.tiles[k],closed:f.doors[k]==='closed',room:l.roomAt[k]??null};});
 const list=overview?all:all.filter(p=>Math.abs(p.x-s.pos.x)<=12&&Math.abs(p.y-s.pos.y)<=12);
 const xs=[s.pos.x,...list.map(p=>p.x)],ys=[s.pos.y,...list.map(p=>p.y)];
 const minX=Math.min(...xs)-1,minY=Math.min(...ys)-1,maxX=Math.max(...xs)+1,maxY=Math.max(...ys)+1;
 const w=Math.max(9,maxX-minX+1),h=Math.max(9,maxY-minY+1);
 return{x:minX-Math.floor((w-(maxX-minX+1))/2),y:minY-Math.floor((h-(maxY-minY+1))/2),width:w,height:h,tiles:list};
}
