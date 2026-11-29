import {el} from './cbse-ui.js';
import {rollDateText} from './cbse-roll-call-time.js';

export async function renderCompletedRemedial(parent,request){
 const section=el('section',undefined,'remedial-public');
 const status=el('p','Loading completed classes…');
 status.setAttribute('role','status');
 section.append(el('h2','Completed remedial classes'),status);
 parent.append(section);
 try{
  const {rows}=await request({});
  if(!section.isConnected)return;
  status.textContent=rows.length?rows.length+' completed classes':'No completed remedial classes yet.';
  const list=el('div'),more=el('button','Show more classes');
  more.type='button';
  let offset=0;
  function showNext(){
   for(const row of rows.slice(offset,offset+12)){
    const strip=el('article',undefined,'remedial-public-strip'),details=el('div');
    const heading=row.teacher+' · '+row.classId+'-'+row.sections.join(', ')+' · '+row.subject;
    details.append(el('strong',heading),el('p',rollDateText(row.date)+' · '+row.present+' present · '+row.absent+' absent'));
    strip.append(details);list.append(strip);
    if(row.hasPhoto){
     const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();
      request({operation:'photo',planId:row.planId,date:row.date}).then(async ({photo})=>{
       if(!strip.isConnected||!photo)return;
       const image=el('img');image.src=photo;image.alt='Remedial class photo · '+heading;
       await image.decode();
       strip.append(image);
      }).catch(()=>{});
     },{rootMargin:'150px'});
     observer.observe(strip);
    }
   }
   offset+=12;more.hidden=offset>=rows.length;
  }
  more.onclick=showNext;section.append(list,more);showNext();
 }catch(error){status.textContent=error.message;}
}
