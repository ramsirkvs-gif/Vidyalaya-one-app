import {remedialStatusLabel,remedialTeacherCanEdit} from './cbse-remedial-status.js';
import {remedialPriorityAbsentees,remedialAbsenceReminderText} from './cbse-remedial-absence-reminder.js';
import {el,options} from './cbse-ui.js';
import {rollDateText} from './cbse-roll-call-time.js';
import {remedialToday} from './cbse-remedial-model.js';
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
export function openRemedialClass(plan,ctx,credentials,refresh,initialDate){
 const dialog=el('dialog',undefined,'remedial-class-dialog'),dates=el('select'),body=el('div'),message=el('p'),actions=el('div',undefined,'actions');
 let stream,photo,evidence,saving=false,closed=false,editingAttendance=false;
 const classPin=el('input');classPin.type='password';classPin.inputMode='numeric';classPin.autocomplete='off';classPin.placeholder='Your personal PIN';classPin.setAttribute('aria-label','Your personal PIN for this class');
 const stop=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null;};
 const close=()=>{if(saving)return;closed=true;stop();dialog.close();dialog.remove();const route=new URLSearchParams(location.hash.slice(1));if(route.get('reportPlan')===plan.id){route.delete('reportPlan');route.delete('reportDate');history.replaceState(null,'','#'+route);}};
 const dateLabel=el('label','Class date');dateLabel.append(dates);dates.setAttribute('aria-label','Scheduled class date');
 dialog.append(el('h3',ctx.principal?'Review attendance & evidence':'Attendance & remedial class record'),el('p',plan.teacherName+' · '+plan.classId+'-'+(plan.sections||[plan.section]).join(', ')+' · '+plan.subjectName),dateLabel,body,message,actions,button('Close',close));
 message.setAttribute('role','status');message.setAttribute('aria-live','polite');dialog.dataset.portalDirty='true';document.body.append(dialog);dialog.addEventListener('close',stop);dialog.addEventListener('cancel',event=>{event.preventDefault();classPin.blur();message.textContent='PIN entry cancelled. Your attendance and photo remain here; enter your PIN when ready.';});
 const submittedDates=plan.dates.filter(d=>plan.sessions?.[d]?.submittedAt),reviewDate=ctx.principal?(submittedDates.at(-1)):null;
 options(dates,plan.dates.map(d=>[d,rollDateText(d)]),initialDate||reviewDate|| (plan.dates.includes(remedialToday())?remedialToday():plan.dates[0]));dialog.showModal();
 async function send(operation,extra={}){
  if(saving)return;if(!ctx.principal&&operation!=='evidence'&&!classPin.value.trim()){message.textContent='Enter your existing personal PIN. Your attendance and photo remain here.';classPin.focus();return;}const date=dates.value;saving=true;message.textContent=operation==='evidence'?'Loading photo…':'Submitting attendance and photo… Please wait.';dates.disabled=true;const locked=[...body.querySelectorAll('input,button,select,textarea')].filter(control=>!control.disabled);locked.forEach(control=>control.disabled=true);actions.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const r=await ctx.submit({...credentials(),...(!ctx.principal?{pin:classPin.value}:{}),operation,planId:plan.id,date,sessionRevision:plan.sessions?.[date]?.revision||0,...extra});
   if(closed)return;
   if(operation==='evidence'){message.textContent='';return r;}
   plan=(ctx.currentMission?.()||ctx.mission).remedialPlans[plan.id];classPin.value='';editingAttendance=false;refresh();draw();message.textContent=operation==='share-photo'?(extra.shared?'Photo shared on the public list.':'Photo removed from the public list.'):'Class completed. Attendance and photo saved.';return r;
  }catch(e){if(!closed)message.textContent=e.message+(ctx.principal?' Please retry the review.':' Your attendance and photo remain here; you can retry.');}
  finally{saving=false;locked.forEach(control=>control.disabled=false);dates.disabled=false;actions.querySelectorAll('button').forEach(b=>b.disabled=false);}
 }
 function draw(){
  stop();photo=null;evidence=null;body.replaceChildren();actions.replaceChildren();const session=plan.sessions?.[dates.value]||{};body.append(el('p','Report any time on the scheduled date until 11:59 PM IST, including after the class ends.','notice'));
  if(session.returnComment)body.append(el('p',(session.status==='returned'?'Principal’s return comment: ':'Previous return comment: ')+session.returnComment,'notice error'));
  if(session.submittedAt&&(ctx.principal||!remedialTeacherCanEdit(plan,dates.value)||!editingAttendance&&session.status!=='returned')){
   body.append(el('strong',remedialStatusLabel(plan,dates.value)),el('p',(session.presentKeys||[]).length+' present · '+(session.absentKeys||[]).length+' absent'),el('p','Submitted by '+session.submittedByName+' · '+new Date(session.submittedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})));
   if(session.status==='returned')body.append(el('p','Returned to the teacher for correction. The teacher may correct it on the class day.','notice'));if(session.approvalComment)body.append(el('p','Principal’s comment: '+session.approvalComment,'notice success'));
   const attendance=el('details');attendance.append(el('summary','View recorded attendance'));attendance.open=!!ctx.principal;
   for(const key of plan.studentKeys){const [cl,sid,id]=key.split(':'),person=ctx.draft.classes?.[cl]?.sections?.[sid]?.students?.[id];attendance.append(el('p',(person?.name||key)+' · '+((session.presentKeys||[]).includes(key)?'Present':'Absent')));}body.append(attendance);
   if(!ctx.principal&&!remedialTeacherCanEdit(plan,dates.value))body.append(el('p','Attendance editing is closed for this record.','notice'));
   if(!ctx.principal&&remedialTeacherCanEdit(plan,dates.value))actions.append(button('Edit today’s attendance',()=>{editingAttendance=true;draw();}));
   if(ctx.principal){
    if(plan.status!=='cancelled'&&session.status!=='returned'&&session.evidence?.ref){
     const shared=session.publicPhotoRef===session.evidence.ref;
     actions.append(button(shared?'Remove photo from public list':'Share photo on public list',()=>{
      if(!shared&&!confirm('Share this class photo publicly? Confirm the school has permission to share it.'))return;
      send('share-photo',{shared:!shared});
     }));
    }
    actions.append(button('View captured evidence',async()=>{const r=await send('evidence');if(r?.photo?.photo){body.querySelector('[data-class-photo]')?.remove();const holder=el('div'),image=el('img');holder.dataset.classPhoto='true';image.src=r.photo.photo;image.alt='Captured class evidence';image.style.maxWidth='100%';holder.append(image,el('p','Captured '+new Date(session.evidence.capturedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})));if(Number.isFinite(session.evidence.latitude)&&Number.isFinite(session.evidence.longitude)){const map=el('a','View photo location in Google Maps');map.href='https://www.google.com/maps?q='+session.evidence.latitude+','+session.evidence.longitude;map.target='_blank';map.rel='noopener';holder.append(map);}body.append(holder);}}));

   }return;
  }
  if(ctx.principal){body.append(el('strong','Attendance not submitted'),el('p','The teacher has not submitted attendance and class evidence for this date. The class is completed when the teacher submits attendance and a photo.','notice'));return;}
  if(!remedialTeacherCanEdit(plan,dates.value)){body.append(el('p','Attendance editing is closed for this record.','notice'));return;}
  const attendance=el('div',undefined,'remedial-session-attendance'),checks=[],count=el('p');let remindedAbsent='';const remindAbsences=()=>{const absent=remedialPriorityAbsentees(ctx.draft,ctx.currentMission?.()||ctx.mission,plan,checks.filter(c=>c.checked).map(c=>c.value)),signature=JSON.stringify(absent.map(p=>[p.key,p.band]));if(!absent.length){remindedAbsent='';return;}if(signature===remindedAbsent)return;remindedAbsent=signature;window.alert(remedialAbsenceReminderText(absent));};
  const updateCount=()=>{count.textContent=checks.filter(c=>c.checked).length+' present · '+checks.filter(c=>!c.checked).length+' absent';};
  body.append(el('h4','1. Mark attendance'),el('p','Tick present students. Unticked students are absent.'),button('Mark all present',()=>{checks.forEach(c=>c.checked=true);remindedAbsent='';updateCount();}),count,attendance);
  for(const key of plan.studentKeys){const [cl,sid,id]=key.split(':'),person=ctx.draft.classes?.[cl]?.sections?.[sid]?.students?.[id],label=el('label',(person?.name||key)+' · Roll '+(person?.roll||'')),check=el('input');check.type='checkbox';check.value=key;check.checked=!!session.submittedAt&&(session.presentKeys||[]).includes(key);check.onchange=()=>{updateCount();if(!check.checked)remindAbsences();else remindedAbsent='';};checks.push(check);label.prepend(check);attendance.append(label);}updateCount();
  if(session.submittedAt){body.append(el('p','The captured class evidence is retained. Update late arrivals and save attendance again today.','notice'),classPin);actions.append(button(session.status==='returned'?'Resubmit corrected attendance':'Save attendance changes with PIN',()=>{remindAbsences();send('amend-attendance',{presentKeys:checks.filter(c=>c.checked).map(c=>c.value)});}));return;}
  const camera=el('div'),video=el('video'),preview=el('img'),cameraMessage=el('p');preview.alt='Selected class photo evidence';video.autoplay=true;video.muted=true;video.playsInline=true;video.hidden=preview.hidden=true;video.style.width=preview.style.width='100%';body.append(el('h4',session.status==='returned'?'2. Previously submitted class evidence':'2. Attach photo evidence'),camera);if(session.status==='returned')body.append(el('p','Your previously submitted evidence will be retained when you resubmit. You may capture a replacement only on the original class date.','notice'));
  const capture=button('Capture photo',()=>{try{
   if(!stream||!video.videoWidth)throw Error('Wait for the camera picture, then capture.');
   const canvas=document.createElement('canvas'),scale=Math.min(1,1000/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
   const captured=canvas.toDataURL('image/jpeg',.6);if(captured.length>1000000)throw Error('Photo is too large. Retake it.');
   photo=captured;evidence={ref:'photo_'+crypto.randomUUID().replaceAll('-',''),capturedAt:Date.now(),locationStatus:'not-collected'};preview.src=photo;preview.hidden=false;video.hidden=true;stop();takePhoto.hidden=false;takePhoto.textContent='Retake photo';capture.hidden=true;cameraMessage.textContent='Photo ready · capture time recorded.';message.textContent='Ready to submit record and attendance.';
  }catch(e){cameraMessage.textContent=e.message;}});
  const takePhoto=button('Take photo',async()=>{if(saving)return;remindAbsences();stop();takePhoto.disabled=true;try{
   const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1200}},audio:false});if(closed){opened.getTracks().forEach(t=>t.stop());return;}stream=opened;video.srcObject=stream;video.hidden=false;await video.play();preview.hidden=true;takePhoto.hidden=true;capture.hidden=false;cameraMessage.textContent='Tap Capture photo. No location permission needed.';
  }catch(e){cameraMessage.textContent='Allow camera access to take the photo. '+e.message;}finally{takePhoto.disabled=false;}});capture.hidden=true;camera.append(takePhoto,video,preview,cameraMessage,capture);
  const uploadLabel=el('label','Attach class photo'),upload=el('input');upload.type='file';upload.accept='image/*';upload.setAttribute('aria-label','Attach class photo');uploadLabel.append(upload);camera.append(uploadLabel);let loadingPhoto=false;
  upload.onchange=async()=>{const file=upload.files?.[0];if(!file||saving)return;loadingPhoto=true;cameraMessage.textContent='Preparing photo…';try{const image=await createImageBitmap(file),canvas=document.createElement('canvas'),scale=Math.min(1,1000/Math.max(image.width,image.height));canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close();const selected=canvas.toDataURL('image/jpeg',.6);if(selected.length>1000000)throw Error('Photo is too large. Choose a smaller photo.');if(closed)return;stop();photo=selected;evidence={ref:'photo_'+crypto.randomUUID().replaceAll('-',''),capturedAt:Date.now(),locationStatus:'not-collected'};preview.src=photo;preview.hidden=false;video.hidden=true;capture.hidden=true;takePhoto.hidden=false;cameraMessage.textContent='Photo ready · selected for this class report.';}catch(e){cameraMessage.textContent='Could not prepare this photo. '+e.message;}finally{loadingPhoto=false;upload.value='';}};

  body.append(el('h4','3. Submit record & attendance'));if(!ctx.principal)body.append(classPin);
  actions.append(button(session.status==='returned'?'Resubmit record & attendance':'Submit record & attendance',()=>{if(loadingPhoto){message.textContent='Please wait while the photo is prepared.';return;}if((!photo||!evidence)&&!(session.status==='returned'&&session.evidence?.ref)){message.textContent='Take and capture the class photo first, or attach a class photo.';return;}remindAbsences();send('complete',{presentKeys:checks.filter(c=>c.checked).map(c=>c.value),...(session.status==='returned'&&!photo?{reuseEvidence:true}:{photo,evidence})});}));
 }
 dates.onchange=()=>{message.textContent='';editingAttendance=false;draw();};draw();
}
