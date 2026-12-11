import {randomBytes} from 'node:crypto';

const livePath='cbse/chamber/liveSpeaker';
const roomDuration=8*60*60*1000;
const ticketDuration=45000;
const attemptWindow=5*60*1000;
const attemptLimit=5;
const validID=value=>typeof value==='string'&&/^[0-9a-f-]{36}$/.test(value);
const validPIN=value=>typeof value==='string'&&/^\d{3}$/.test(value);
const validTicket=value=>typeof value==='string'&&/^[0-9a-f]{32}$/.test(value);
const validSDP=value=>typeof value==='string'&&value.length<=20000&&value.startsWith('v=0');

export async function schoolBellLive(input,{read,transaction,now,AccessError,hashPIN,verifyPIN}){
 const {liveOperation,receiver,speaker,passcode,ticket,sdp}=input;
 const time=now();
 const active=room=>room&&room.expiresAt>time;
 const receiverMatches=room=>active(room)&&validID(receiver)&&room.receiver===receiver;
 const speakerMatches=room=>active(room)&&validID(speaker)&&room.speaker===speaker;
 const unavailable=()=>new AccessError('No speaker PC is ready. Click Make this PC the live speaker on the PC and connect again.',409);
 const invalid=()=>new AccessError('The live connection expired. Connect your phone again.',409);
 const needsPIN=()=>new AccessError('Set your live announcement passcode first.',409);
 const attemptCount=state=>state?.attempts?.expiresAt>time?state.attempts.count:0;
 const locked=()=>new AccessError('Too many incorrect passcodes. Try again in five minutes.',429);

 if(liveOperation==='status'){
  const {room}=await read(livePath)||{};
  if(receiverMatches(room))return {ok:true,speaker:room.speaker||null,offer:room.offer||null};
  if(speakerMatches(room))return {ok:true,answer:room.answer||null};
  throw invalid();
 }
 if(liveOperation==='set-passcode'){
  if(!validPIN(passcode))throw new AccessError('Choose exactly three digits.',400);
  const saved=await hashPIN(passcode);
  const result=await transaction(livePath,()=>({passcode:saved}));
  if(!result.committed)throw invalid();
  return {ok:true,passcodeSet:true};
 }
 if(liveOperation==='authorize'){
  if(!validID(speaker)||!validPIN(passcode))throw new AccessError('Enter your three-digit passcode.',400);
  const state=await read(livePath);
  if(!state?.passcode)throw needsPIN();
  if(!speakerMatches(state.room))throw invalid();
  if(attemptCount(state)>=attemptLimit)throw locked();
  const verified=await verifyPIN(passcode,state.passcode);
  const issued={value:randomBytes(16).toString('hex'),expiresAt:time+ticketDuration};
  const result=await transaction(livePath,current=>{
   if(current?.passcode?.salt!==state.passcode.salt||!speakerMatches(current.room)||attemptCount(current)>=attemptLimit)return;
   if(verified)return {...current,attempts:null,room:{...current.room,ticket:issued}};
   return {...current,attempts:{count:attemptCount(current)+1,expiresAt:attemptCount(current)?current.attempts.expiresAt:time+attemptWindow},
    room:{...current.room,ticket:null}};
  });
  if(!result.committed){
   if(attemptCount(await read(livePath))>=attemptLimit)throw locked();
   throw invalid();
  }
  if(!verified){
   if(attemptCount(result.snapshot.val())>=attemptLimit)throw locked();
   throw new AccessError('The live announcement passcode is incorrect.',403);
  }
  return {ok:true,ticket:issued.value,validForMs:ticketDuration};
 }
 if(!['receive','offer','answer','claim','disconnect'].includes(liveOperation))throw new AccessError('Choose a live speaker action.',400);
 if(liveOperation==='receive'&&!validID(receiver)||
    liveOperation==='offer'&&(!validID(speaker)||!validSDP(sdp))||
    liveOperation==='answer'&&(!validID(receiver)||!validID(speaker)||!validSDP(sdp))||
    liveOperation==='claim'&&(!validID(receiver)||!validID(speaker)||!validTicket(ticket))){
  throw new AccessError('Invalid live speaker information.',400);
 }
 const result=await transaction(livePath,state=>{
  if(!state?.passcode)return;
  const {room}=state;
  if(liveOperation==='receive')return {...state,room:{receiver,expiresAt:time+roomDuration}};
  if(liveOperation==='offer'&&active(room)){
   return {...state,room:{receiver:room.receiver,expiresAt:room.expiresAt,speaker,offer:sdp}};
  }
  if(liveOperation==='answer'&&receiverMatches(room)&&room.speaker===speaker)return {...state,room:{...room,answer:sdp}};
  if(liveOperation==='claim'&&receiverMatches(room)&&room.speaker===speaker&&room.ticket?.value===ticket&&room.ticket.expiresAt>time){
   return {...state,room:{...room,ticket:null}};
  }
  if(liveOperation==='disconnect'){
   if(receiverMatches(room))return {...state,room:null};
   if(speakerMatches(room))return {...state,room:{receiver:room.receiver,expiresAt:room.expiresAt}};
  }
 });
 if(!result.committed){
  if(liveOperation==='disconnect')return {ok:true};
  if(liveOperation==='claim')throw new AccessError('The announcement unlock expired. Enter your passcode again.',409);
  if(liveOperation==='offer'||liveOperation==='receive'){
   const state=await read(livePath);
   if(!state?.passcode)throw needsPIN();
   throw unavailable();
  }
  throw invalid();
 }
 return {ok:true};
}
