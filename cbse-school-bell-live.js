const maxTalkMs=30000;
const pairingTimeoutMs=30000;

function gatherICE(peer){
 if(peer.iceGatheringState==='complete')return Promise.resolve();
 return new Promise(resolve=>{
  const finish=()=>{
   clearTimeout(timer);
   peer.removeEventListener('icegatheringstatechange',changed);
   resolve();
  };
  const changed=()=>{if(peer.iceGatheringState==='complete')finish();};
  const timer=setTimeout(finish,4500);
  peer.addEventListener('icegatheringstatechange',changed);
 });
}

export function mountSchoolBellLive(host,request,pa,{open=false}={}){
 const panel=document.createElement('details');
 panel.className='school-bell';
 panel.open=open;
 host.prepend(panel);
 const make=(tag,text,parent=panel)=>{
  const element=document.createElement(tag);
  if(text)element.textContent=text;
  parent.append(element);
  return element;
 };
 const button=(label,parent=panel)=>{
  const element=make('button',label,parent);
  element.type='button';
  return element;
 };
 make('summary','Private live announcement');
 make('p','Sign in as Principal on both devices. Make the PC connected to the school speakers the receiver, then enter its code on your phone. If Chrome asks for microphone permission, allow it and hold to talk again.');
 const controls=make('div');controls.className='bell-controls';
 const receive=button('Make this PC the live speaker',controls);
 const codeLabel=make('label','Speaker pairing code',controls),code=make('input','',codeLabel);
 code.maxLength=8;code.autocomplete='off';code.spellcheck=false;
 const connect=button('Pair this phone',controls);
 const disconnect=button('Disconnect live announcement',controls);
 const pairing=make('p');
 const announce=make('div');announce.hidden=true;announce.className='bell-controls';
 const armLabel=make('label','',announce),arm=make('input','',armLabel);
 arm.type='checkbox';
 armLabel.append(' I intend to speak to the school');
 const talk=button('Hold to talk',announce);
 talk.style.touchAction='none';
 const status=make('p','Microphone off.');
 status.setAttribute('role','status');
 const call=(liveOperation,fields={})=>request({operation:'live',liveOperation,...fields});
 let session,closed=false,hold,gate,gateTimer,pollTimer;
 const current=value=>session===value&&!closed;
 function refresh(){
  receive.disabled=connect.disabled=code.disabled=!!session;
  disconnect.hidden=!session;
  announce.hidden=session?.role!=='speaker'||session.channel?.readyState!=='open';
  announce.style.display=announce.hidden?'none':'';
  talk.disabled=!arm.checked;
 }
 function send(value,action,id){
  if(value.channel?.readyState==='open'){
   try{value.channel.send(JSON.stringify({action,id}));}catch{}
  }
 }
 function muteReceiver(){
  clearTimeout(gateTimer);
  gate=null;
  if(session?.gain)session.gain.gain.value=0;
  pa.active=false;
  pa.refresh?.();
 }
 function endHold(){
  if(!hold)return;
  const old=hold;
  hold=null;
  arm.checked=false;
  refresh();
  clearTimeout(old.timer);
  old.track?.stop();
  if(old.value.sender)void old.value.sender.replaceTrack(null).catch(()=>{});
  send(old.value,'stop',old.id);
  if(current(old.value))status.textContent='Microphone off.';
 }
 function closePeer(value){
  value.channel?.close();
  value.peer?.close();
  value.source?.disconnect();
  value.gain?.disconnect();
  value.channel=value.peer=value.source=value.gain=null;
 }
 function stop(message='Microphone off. Live announcement disconnected.'){
  const old=session;
  endHold();muteReceiver();
  session=null;
  clearTimeout(pollTimer);
  if(old){
   closePeer(old);
   void call('disconnect',{[old.role]:old.id}).catch(()=>{});
  }
  arm.checked=false;
  pairing.textContent='';
  status.textContent=message;
  refresh();
 }
 function peerFor(value){
  const peer=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
  value.peer=peer;
  peer.onconnectionstatechange=()=>{
   if(!current(value)||value.peer!==peer)return;
   if(['failed','disconnected','closed'].includes(peer.connectionState)){
    if(value.role==='speaker')stop('Connection lost. Microphone off.');
    else{
     muteReceiver();
     status.textContent='Phone connection lost. Disconnect and pair again.';
    }
   }
  };
  return peer;
 }
 function setupReceiverChannel(value,channel){
  value.channel=channel;
  channel.onopen=()=>{if(current(value))status.textContent='Phone paired. Speaker standing by.';};
  channel.onclose=()=>{if(current(value)&&value.channel===channel){muteReceiver();status.textContent='Phone disconnected. Speaker standing by.';}};
  channel.onmessage=event=>{
   if(!current(value)||value.channel!==channel)return;
   let message;try{message=JSON.parse(event.data);}catch{return;}
   if(!message||typeof message.id!=='string')return;
   if(message.action==='stop'&&gate===message.id){
    muteReceiver();status.textContent='Speaker standing by.';
   }
   if(message.action==='start'){
    if(gate||!value.gain||value.peer.connectionState!=='connected'||value.audio.state!=='running'||!pa.canSpeak?.()){
     send(value,'busy',message.id);return;
    }
    gate=message.id;
    pa.active=true;pa.refresh?.();
    value.gain.gain.value=1;
    status.textContent='LIVE · announcement playing on this PC.';
    gateTimer=setTimeout(()=>{muteReceiver();status.textContent='Live limit reached. Speaker standing by.';},maxTalkMs);
    send(value,'ready',message.id);
   }
  };
 }
 async function acceptOffer(value,result){
  value.remote=result.speaker;
  const peer=peerFor(value);
  peer.ondatachannel=event=>{
   if(current(value)&&value.peer===peer&&event.channel.label==='school-pa')setupReceiverChannel(value,event.channel);
  };
  peer.ontrack=event=>{
   if(!current(value)||value.peer!==peer||event.track.kind!=='audio')return;
   value.source=value.audio.createMediaStreamSource(new MediaStream([event.track]));
   value.gain=value.audio.createGain();
   value.gain.gain.value=0;
   value.source.connect(value.gain).connect(value.audio.destination);
  };
  await peer.setRemoteDescription({type:'offer',sdp:result.offer});
  await peer.setLocalDescription(await peer.createAnswer());
  await gatherICE(peer);
  if(current(value)&&value.peer===peer)await call('answer',{receiver:value.id,speaker:result.speaker,sdp:peer.localDescription.sdp});
 }
 async function poll(value){
  if(!current(value))return;
  try{
   const result=await call('status',{[value.role]:value.id});
   if(!current(value))return;
   if(value.role==='receiver'&&value.remote!==result.speaker){
    muteReceiver();closePeer(value);value.remote=result.speaker;
    if(result.offer)await acceptOffer(value,result);
   }
   if(value.role==='speaker'){
    if(result.answer&&!value.peer.remoteDescription)await value.peer.setRemoteDescription({type:'answer',sdp:result.answer});
    if(value.channel.readyState!=='open'&&Date.now()>value.deadline)throw Error('Could not reach the speaker PC. Try both devices on the school Wi-Fi.');
   }
  }catch(error){if(current(value))stop(error.message+' Microphone off.');return;}
  if(current(value))pollTimer=setTimeout(()=>void poll(value),1600);
 }
 receive.onclick=async()=>{
  if(session)return;
  const value={role:'receiver',id:crypto.randomUUID(),remote:null};
  session=value;refresh();
  try{
   value.audio=await pa.openAudio();
   if(!current(value))return;
   const result=await call('receive',{receiver:value.id});
   if(!current(value)){void call('disconnect',{receiver:value.id}).catch(()=>{});return;}
   pairing.textContent='Pairing code · '+result.code.toUpperCase();
   status.textContent='Speaker standing by. Pair your phone using this code.';
   void poll(value);
  }catch(error){if(current(value))stop(error.message);}
 };
 connect.onclick=async()=>{
  if(session)return;
  const pairingCode=code.value.trim().toLowerCase();
  if(!/^[0-9a-f]{8}$/.test(pairingCode)){status.textContent='Enter the eight-character code shown on the speaker PC.';return;}
  const value={role:'speaker',id:crypto.randomUUID(),deadline:Date.now()+pairingTimeoutMs};
  session=value;refresh();
  status.textContent='Pairing with the speaker PC. Microphone off.';
  try{
   const peer=peerFor(value);
   value.sender=peer.addTransceiver('audio',{direction:'sendonly'}).sender;
   const channel=peer.createDataChannel('school-pa');
   value.channel=channel;
   channel.onopen=()=>{if(current(value)){status.textContent='Paired. Microphone off.';refresh();}};
   channel.onclose=()=>{if(current(value))stop('Speaker disconnected. Microphone off.');};
   channel.onmessage=event=>{void handleReply(value,event);};
   await peer.setLocalDescription(await peer.createOffer());
   await gatherICE(peer);
   if(!current(value))return;
   await call('offer',{code:pairingCode,speaker:value.id,sdp:peer.localDescription.sdp});
   if(current(value))void poll(value);
   else void call('disconnect',{speaker:value.id}).catch(()=>{});
  }catch(error){if(current(value))stop(error.message+' Microphone off.');}
 };
 async function handleReply(value,event){
  let reply;try{reply=JSON.parse(event.data);}catch{return;}
  const attempt=hold;
  if(!current(value)||!attempt||!reply||reply.id!==attempt.id)return;
  if(reply.action==='busy'){endHold();status.textContent='The speaker is busy or unavailable. Microphone off.';return;}
  if(reply.action!=='ready')return;
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   const [track]=stream.getAudioTracks();
   if(!track||hold!==attempt||!current(value)||!arm.checked){stream.getTracks().forEach(item=>item.stop());return;}
   attempt.track=track;
   await value.sender.replaceTrack(track);
   if(hold===attempt)status.textContent='LIVE · release to mute.';
  }catch(error){if(hold===attempt){endHold();status.textContent='Microphone unavailable. '+error.message;}}
 }
 function beginHold(){
  if(hold||!arm.checked||session?.role!=='speaker'||session.channel?.readyState!=='open'||document.hidden)return;
  const value=session,id=crypto.randomUUID();
  hold={value,id,timer:setTimeout(endHold,maxTalkMs-500)};
  status.textContent='Waiting for speaker. Keep holding to talk.';
  send(value,'start',id);
 }
 talk.onpointerdown=event=>{
  if(event.button!==0||!event.isPrimary)return;
  event.preventDefault();
  talk.setPointerCapture(event.pointerId);
  beginHold();
 };
 talk.onpointerup=talk.onpointercancel=talk.onlostpointercapture=endHold;
 talk.onkeydown=event=>{
  if(![' ','Enter'].includes(event.key))return;
  event.preventDefault();
  if(!event.repeat)beginHold();
 };
 talk.onkeyup=event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();endHold();}};
 talk.onblur=endHold;
 arm.onchange=()=>{if(!arm.checked)endHold();refresh();};
 function disarm(){endHold();arm.checked=false;refresh();}
 panel.ontoggle=()=>{if(!panel.open)disarm();};
 disconnect.onclick=()=>stop();
 pa.disconnect=disconnect.onclick;
 const onHidden=()=>{if(document.hidden)disarm();};
 const onHide=()=>stop();
 document.addEventListener('visibilitychange',onHidden);
 window.addEventListener('blur',disarm);
 window.addEventListener('pagehide',onHide);
 refresh();
 return ()=>{
  stop();closed=true;
  delete pa.disconnect;
  document.removeEventListener('visibilitychange',onHidden);
  window.removeEventListener('blur',disarm);
  window.removeEventListener('pagehide',onHide);
  panel.remove();
 };
}
