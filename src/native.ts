// Adapter for the installed Chub SDK 0.3.7 MessagingService.
// This structural subset also permits deterministic offline tests.
export type SpeakerRef = {anonymizedId:string;isRemoved:boolean};
export type SpeakerList = Record<string,SpeakerRef>;
export type NativeReply = {success:boolean;error:string|null;identity:string};
export type NativeMessenger = {
 impersonate(request:{speaker_id:string;parent_id:null;is_main:true;message:string}):Promise<NativeReply|null>;
 nudge(request:{speaker_id:string;parent_id:string;is_main:true;stage_directions:string;participants:null}):Promise<NativeReply|null>;
};
export function selectSpeaker(list:SpeakerList,preferred?:string|null):string|null {
 const ids=[...new Set(Object.values(list).filter(s=>!s.isRemoved&&typeof s.anonymizedId==='string'&&s.anonymizedId.trim()).map(s=>s.anonymizedId))];
 return preferred!=null&&ids.includes(preferred)?preferred:ids.length===1?ids[0]:null;
}
export type SendResult={kind:'sent';identity:string}|{kind:'not-confirmed'|'message-only'|'cancelled';reason:string};
// Never guess IDs, send duplicate messages, retry automatically or attach a bot to the wrong parent.
export async function sendNative(messenger:NativeMessenger,player:string,bot:string,text:string,directions:string,onMessage:(id:string)=>boolean,onNudge:()=>void):Promise<SendResult>{
 if(!player.trim()||!bot.trim()||player===bot||!text.trim())return {kind:'not-confirmed',reason:'Missing or ambiguous speaker / action.'};
 let created:NativeReply|null;
 try {created=await messenger.impersonate({speaker_id:player,parent_id:null,is_main:true,message:text});}
 catch {return {kind:'not-confirmed',reason:'Player message was not confirmed. Check the chat before trying again.'};}
 if(!created||created.success!==true||created.error||typeof created.identity!=='string'||!created.identity.trim()||created.identity==='-2')return {kind:'not-confirmed',reason:'Player message was not confirmed. Check the chat before trying again.'};
 if(!onMessage(created.identity))return {kind:'cancelled',reason:'Chat state changed. The player message may exist; generation was not requested.'};
 onNudge();
 try {
  const reply=await messenger.nudge({speaker_id:bot,parent_id:created.identity,is_main:true,stage_directions:directions,participants:null});
  if(!reply||reply.success!==true||reply.error||typeof reply.identity!=='string'||!reply.identity.trim())return {kind:'message-only',reason:'Player message created, but AI generation was not confirmed. Check the chat; do not resend the action.'};
  return {kind:'sent',identity:reply.identity};
 } catch {return {kind:'message-only',reason:'Player message created, but AI generation was not confirmed. Check the chat; do not resend the action.'};}
}
