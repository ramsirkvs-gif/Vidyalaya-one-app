import {rollNameKey,rollStaffIdentityIds,secondaryStaffEntry} from './cbse-roll-call-roster.js';
import {primaryStaffEntry} from './cbse-primary-roster.js';
import {el} from './cbse-ui.js';
import {dialNumber} from './cbse-contact-model.js';
export function whatsappNumber(value){const phone=dialNumber(value);if(!phone)return '';const digits=phone.replace(/^\+/,'');return digits.length===10?'91'+digits:digits.length===11&&digits[0]==='0'?'91'+digits.slice(1):digits;}
export function whatsappLink(number,label='WhatsApp',ariaLabel='Open WhatsApp'){const wa=whatsappNumber(number);if(!wa)return null;const a=el('a',label,'button whatsapp-link');a.href='https://wa.me/'+wa;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',ariaLabel);const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');const path=document.createElementNS(icon.namespaceURI,'path');path.setAttribute('fill','currentColor');path.setAttribute('d','M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.2 1.6 6L0 24l6.3-1.6c1.7 1 3.7 1.5 5.7 1.5 6.6 0 12-5.3 12-11.9 0-3.2-1.2-6.2-3.5-8.5ZM12 21.9c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.3-.4A9.9 9.9 0 0 1 2 12C2 6.5 6.5 2 12 2s10 4.5 10 10-4.5 9.9-10 9.9Zm5.5-7.4-1.8-.9c-.3-.1-.5-.2-.7.1l-.8 1c-.1.2-.3.2-.6.1-2.3-1.1-3.8-3.4-3.9-3.6-.1-.2 0-.4.1-.5l.6-.7c.2-.2.3-.4.2-.7l-.8-2c-.2-.5-.5-.4-.7-.4h-.6c-.2 0-.5.1-.7.3-.7.7-1.1 1.5-1.1 2.5 0 1.5 1.1 3 1.3 3.2.2.2 2.2 3.4 5.4 4.7 2.1.9 3 .8 3.7.6.8-.2 1.8-1 2-1.7.2-.7.2-1.3.1-1.4-.1-.2-.3-.3-.6-.4Z');icon.append(path);a.prepend(icon);return a;}
export function renderStaffContact(parent,contact={}){const phone=dialNumber(contact.mobile||contact.phone),wa=whatsappNumber(contact.whatsapp||phone);if(!phone&&!wa)return;const actions=el('div',undefined,'actions staff-contact-actions');if(phone){const a=el('a','☎ '+phone,'button');a.href='tel:'+phone;a.setAttribute('aria-label','Call teacher');actions.append(a);}if(wa)actions.append(whatsappLink(contact.whatsapp||phone,'WhatsApp','Message teacher on WhatsApp'));parent.append(actions);}
export function importStaffContacts(header,rows,mission,staff){if(header.join(',')==='SN,Staff name,Mobile number')return importNamedStaffContacts(rows,mission,staff);if(header.join(',')!=='StaffId,Name,MobileNumber,WhatsAppNumber')throw Error('Use the prepared staff contacts CSV.');const contacts={...mission.staffContacts},seen=new Set();let changed=0;for(const row of rows){if(row.length!==4)throw Error('Each staff contact row needs four columns.');const[id,name,mobile,whatsapp]=row,t=staff[id];if(!t||t.status!=='active'||t.name.trim().toUpperCase()!==name.trim().toUpperCase())throw Error('Staff contact does not match the active roster: '+name);if(seen.has(id))throw Error('Duplicate staff contact: '+name);seen.add(id);if(mobile&&!dialNumber(mobile)||whatsapp&&!dialNumber(whatsapp))throw Error('Invalid phone number for '+name);const value={mobile:dialNumber(mobile),whatsapp:dialNumber(whatsapp)};if(JSON.stringify(contacts[id])!==JSON.stringify(value)){contacts[id]=value;changed++;}}return {next:{...mission,staffContacts:contacts},changed,total:rows.length};}

function importNamedStaffContacts(rows,mission,staff){
 const contacts={...mission.staffContacts},active=Object.entries(staff).filter(([,person])=>person.status==='active');
 const unmatched=[],seen=new Set();
 let changed=0,total=0;
 for(const row of rows){
  const [,name,raw]=row;
  const number=raw?.trim();
  if(!number||number.toLowerCase()==='missing')continue;
  const mobile=dialNumber(number),key=rollNameKey(name);
  if(!key||!mobile)throw Error('Invalid staff name or mobile number in the contact list.');
  const principal=primaryStaffEntry({name}),secondary=secondaryStaffEntry({name});
  const matches=active.filter(([,person])=>rollNameKey(person.name)===key||
   principal&&primaryStaffEntry(person)?.serial===principal.serial||
   secondary&&secondaryStaffEntry(person)?.serial===secondary.serial);
  const first=matches[0]?.[0];
  if(!first||!matches.every(([id])=>rollStaffIdentityIds(staff,first).includes(id))){unmatched.push(name);continue;}
  for(const [id] of matches){
   if(seen.has(id))throw Error('More than one supplied number matches '+name+'.');
   seen.add(id);
   if(contacts[id]?.mobile===mobile)continue;
   contacts[id]={whatsapp:'',...contacts[id],mobile};
   changed++;
  }
  total++;
 }
 return {next:{...mission,staffContacts:contacts},changed,total,unmatched};
}
