import {randomBytes} from 'node:crypto';

const roomPath='cbse/chamber/liveSpeaker';
const roomDuration=2*60*60*1000;
const validID=value=>typeof value==='string'&&/^[0-9a-f-]{36}$/.test(value);
const validSDP=value=>typeof value==='string'&&value.length<=20000&&value.startsWith('v=0');

export async function schoolBellLive(input,{read,transaction,now,AccessError}){
 const {liveOperation,receiver,speaker,code,sdp}=input;
 const time=now();
 const active=room=>room&&room.expiresAt>time;
 const receiverMatches=room=>active(room)&&validID(receiver)&&room.receiver===receiver;
 const speakerMatches=room=>active(room)&&validID(speaker)&&room.speaker===speaker;
 const invalid=()=>new AccessError('The live speaker is unavailable. Pair the devices again.',409);
 if(liveOperation==='status'){
  const room=await read(roomPath);
  if(receiverMatches(room))return {ok:true,speaker:room.speaker||null,offer:room.offer||null};
  if(speakerMatches(room))return {ok:true,answer:room.answer||null};
  throw invalid();
 }
 if(!['receive','offer','answer','disconnect'].includes(liveOperation))throw new AccessError('Choose a live speaker action.',400);
 if(liveOperation==='receive'&&!validID(receiver)||
    liveOperation==='offer'&&(!validID(speaker)||!validSDP(sdp)||typeof code!=='string'||!/^[0-9a-f]{8}$/.test(code))||
    liveOperation==='answer'&&(!validID(receiver)||!validID(speaker)||!validSDP(sdp))){
  throw new AccessError('Invalid live speaker pairing information.',400);
 }
 const pairingCode=liveOperation==='receive'?randomBytes(4).toString('hex'):null;
 const result=await transaction(roomPath,room=>{
  if(liveOperation==='receive'){
   return {receiver,code:pairingCode,expiresAt:time+roomDuration};
  }
  if(liveOperation==='offer'&&active(room)&&room.code===code&&(!room.speaker||room.speaker===speaker)){
   return {...room,speaker,offer:sdp,answer:null};
  }
  if(liveOperation==='answer'&&receiverMatches(room)&&room.speaker===speaker)return {...room,answer:sdp};
  if(liveOperation==='disconnect'){
   if(receiverMatches(room))return null;
   if(speakerMatches(room))return {receiver:room.receiver,code:room.code,expiresAt:room.expiresAt};
  }
 });
 if(!result.committed){
  if(liveOperation==='disconnect')return {ok:true};
  throw invalid();
 }
 return pairingCode?{ok:true,code:pairingCode}:{ok:true};
}
