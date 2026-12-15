import {el} from './cbse-ui.js';

export function inspectionMeetLink(url,label='Join Google Meet'){
 if(!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(?:\?[a-zA-Z0-9&%=_-]{1,200})?$/.test(url||''))return null;
 const link=el('a',label,'inspection-meet-strip');
 link.href=url;link.target='_blank';link.rel='noopener noreferrer';
 return link;
}

export function inspectionCentralMeet(url){
 const morning=inspectionMeetLink(url,'Join morning assembly');
 if(!morning)return null;
 const section=el('section',undefined,'inspection-central-meet');
 section.append(el('h2','Central Google Meet'),morning,inspectionMeetLink(url,'Join post-inspection meeting'),
  el('small','Both sessions use the same meeting link.'));
 return section;
}

export function inspectionRehearsal(data){
 const box=el('section',undefined,'inspection-rehearsal'),readiness=el('p');
 readiness.setAttribute('role','status');
 box.append(el('h2','Mock check · Tuesday, 15 December 2026'),readiness);
 const join=inspectionMeetLink(data.centralMeet,'Test central Google Meet');
 if(join)box.append(join);
 box.append(el('small','Check camera, microphone and screen sharing. Observers can use Practice form on their assigned rows.'));
 const update=value=>{
  const virtual=value.panel.filter(member=>member.mode==='Virtual').flatMap(member=>(value.slots[member.name]||[]).filter(Boolean));
  const ready=virtual.filter(slot=>slot.meet).length;
  readiness.textContent=(value.centralMeet?'Central Meet link saved':'Central Meet link pending')+' · '+ready+' of '+virtual.length+' virtual classroom links saved';
 };
 update(data);
 return {box,update};
}
