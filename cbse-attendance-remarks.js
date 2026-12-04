import {el} from './cbse-ui.js';
import {rollTimestamp} from './cbse-roll-call-time.js';

export function attendanceRemarksBox(remarks=[]){
 const box=el('span',undefined,'attendance-remarks-box');
 box.append(el('strong','Attendance remarks'));
 for(const {teacher,at,actionTaken,comment} of remarks){
  const text=[...new Set([actionTaken,comment].filter(Boolean))].join('\n');
  if(!text.trim())continue;
  const item=el('span',undefined,'attendance-remark');
  const author=[teacher,at?rollTimestamp(at):''].filter(Boolean).join(' · ');
  if(author)item.append(el('small',author));
  item.append(el('span',text,'attendance-remark-text'));
  box.append(item);
 }
 return box.childElementCount>1?box:null;
}
