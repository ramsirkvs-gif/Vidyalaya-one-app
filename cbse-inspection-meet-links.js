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
