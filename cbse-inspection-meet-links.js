import {el} from './cbse-ui.js';

export function inspectionMeetLink(url,label='Join Google Meet'){
 if(!/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(?:\?[a-zA-Z0-9&%=_-]{1,200})?$/.test(url||''))return null;
 const link=el('a',label,'inspection-meet-strip');
 link.href=url;link.target='_blank';link.rel='noopener noreferrer';
 return link;
}

export const inspectionSessions=[
 {label:'Morning assembly',time:'7:50 / 8:00 a.m. IST',style:'assembly'},
 {label:'Post-inspection meeting',time:'2:10 / 2:15 p.m. IST',style:'post'}
];

export function inspectionCentralMeet(url){
 const section=el('section',undefined,'inspection-central-meet');
 section.append(el('h2','Central Google Meet'));
 for(const {label,time,style} of inspectionSessions){
  const link=inspectionMeetLink(url);
  if(!link)return null;
  link.classList.add('inspection-session-link','inspection-session-'+style);
  const details=el('span');
  details.append(el('strong',label),el('small',time));
  link.replaceChildren(details,el('span','Join Google Meet','inspection-session-action'));
  section.append(link);
 }
 return section;
}
