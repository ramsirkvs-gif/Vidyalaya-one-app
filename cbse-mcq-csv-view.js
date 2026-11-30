import {parseMCQLinkedCSV,mcqLinkedCSVTemplate} from './cbse-mcq-linked.js';
import {verifyCSVTopics} from './cbse-mcq-csv-topics-view.js';
import {syllabusTopics} from './cbse-mcq-syllabus.js';
import {el} from './cbse-ui.js';
import {parseMCQCSV,mcqCSVTemplate,MCQ_CSV_MAX_BYTES} from './cbse-mcq-csv.js';
async function downloadPreparedBiologyCSV(){
 const code=window.prompt('Enter the Biology CSV download code.');
 if(code===null)return;
 const hex=code.trim().replace(/[ -]+/g,'');
 if(!/^[a-f0-9]{32}$/i.test(hex))throw Error('Enter the 32-character Biology CSV download code.');
 const response=await fetch(new URL('./cbse-biology-xii-mcq-download.enc',import.meta.url));
 if(!response.ok)throw Error('The prepared Biology CSV is unavailable. Refresh and try again.');
 const bytes=new Uint8Array(await response.arrayBuffer());
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g),pair=>parseInt(pair,16)),'AES-GCM',false,['decrypt']);
 let csv;
 try{csv=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12)},key,bytes.subarray(12));}
 catch{throw Error('The Biology CSV download code did not match.');}
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),link=el('a');
 link.href=url;
 link.download='Class-XII-Biology-Chapterwise-MCQ-Bank-Pragnya.csv';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function renderMCQCSV(parent,ctx,ui){
 const {button,field,identity,subjectField,errorNode,guarded}=ui;parent.append(el('h3','Bulk upload questions · Class '+ctx.classId),button('One-question contribution',()=>ctx.navigate('contribute')));const form=el('form',undefined,'mcq-csv-form');form.dataset.portalTrackDirty='true';parent.append(form);const details=el('div',undefined,'mcq-compact-details'),who=identity(details,ctx,false,true),subject=subjectField(details,ctx),pinLabel=who.pin?.closest('label');pinLabel?.remove();form.append(details);
 if(!ctx.principal)form.append(el('p','Upload normal questions or a linked set using your own name and personal PIN. Principal login is not required.','muted'));const normalNote=el('p','Normal CSV: Subject, Topic, Question, CorrectAnswer. Put one complete question with A–D options in each row. Up to 999 questions / 2 MB per file. Prepared CSVs can include an embedded Image column.','muted');form.append(el('p','1 · Download the template.  2 · Replace the example rows in Excel and save as CSV UTF-8.  3 · Choose the CSV, review and import.','notice'),normalNote);
 const kind=field(form,'CSV type','mcq-csv-kind','select');for(const [value,label]of [['normal','Normal questions'],['linked','Linked questions · topic-wise sets']]){const option=el('option',label);option.value=value;kind.append(option);}const linkedNote=el('p','Linked CSV: upload multiple topic-wise sets in one file (2–20 questions per set; up to 999 questions / 2 MB). Keep continuous question order: Topic 1 questions 1–5, Topic 2 questions 6–10. Enter SharedPassage on the first question of each set (for example 1 and 6); leave it blank on the following rows. Each new topic needs its own passage.','notice');linkedNote.hidden=true;form.append(linkedNote);const parser=()=>kind.value==='linked'?parseMCQLinkedCSV:parseMCQCSV;const controls=el('div',undefined,'actions'),template=button('Download CSV template',()=>{if(!subject.value){error.textContent='Select the subject first.';error.hidden=false;return;}const name=subject.options[subject.selectedIndex].textContent,url=URL.createObjectURL(new Blob([(kind.value==='linked'?mcqLinkedCSVTemplate:mcqCSVTemplate)(name)],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='MCQ_'+ctx.classId+'_'+subject.value.replace(/[^A-Za-z0-9_-]/g,'_')+(kind.value==='linked'?'_Linked_Sets':'')+'_Template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});controls.append(template);form.append(controls);const file=field(form,'Choose completed CSV','mcq-csv-file');file.type='file';file.accept='.csv,text/csv';const error=errorNode(form),summary=el('p',undefined,'notice'),preview=el('div',undefined,'table-scroll mcq-csv-preview');summary.hidden=true;summary.setAttribute('role','status');form.append(summary,preview);const actions=el('div',undefined,'mcq-submit-actions'),save=el('button',ctx.principal?'Import questions':'Import questions with PIN','primary');save.type='submit';save.disabled=true;if(pinLabel)actions.append(pinLabel);actions.append(save);form.append(actions);let knownTopics=[],topicAliases={},topicMapping={},approvedNewTopics=[],source='',rows=[],working=false,requestId='csv_'+crypto.randomUUID().replaceAll('-','');
 if(ctx.classId==='XII'&&ctx.principal)controls.append(button('Download prepared Biology MCQ bank',async()=>{
  error.hidden=true;
  try{await downloadPreparedBiologyCSV();}
  catch(e){error.textContent=e.message;error.hidden=false;}
 }));

 function validate(){rows=[];save.disabled=true;preview.replaceChildren();summary.hidden=true;error.hidden=true;if(!source)return;try{rows=parser()(source,{subjectId:subject.value,subjectName:subject.options[subject.selectedIndex]?.textContent,classId:ctx.classId,knownTopics,topicAliases,topicMapping,approvedNewTopics});const table=el('table'),head=el('thead'),h=el('tr');for(const name of (kind.value==='linked'?['Question no.','Topic','Shared passage / instructions','Question','Correct answer']:['Row','Topic','Question','Correct answer']))h.append(el('th',name));head.append(h);table.append(head);const body=el('tbody');for(const [index,row] of rows.slice(0,50).entries()){const tr=el('tr');for(const value of (kind.value==='linked'?[index+1,row.topic,row.linkedOrder===1?row.sharedPassage:'—',row.stem,row.answer]:[row.rowNumber,row.topic,row.stem,row.answer]))tr.append(el('td',String(value)));if(row.image){const diagram=el('img');diagram.src=row.image;diagram.alt='Question diagram';diagram.width=160;tr.cells[2].append(el('br'),diagram);}body.append(tr);}table.append(body);preview.append(table);summary.textContent=(kind.value==='linked'?(new Set(rows.map(row=>row.linkedGroup)).size===1?'One linked set · ':new Set(rows.map(row=>row.linkedGroup)).size+' linked sets · '):'')+rows.length+' rows ready · '+(rows.some(row=>row.image)?rows.filter(row=>row.image).length+' with diagrams · ':'')+'Preview: first '+Math.min(rows.length,50)+' rows · '+(kind.value==='linked'?'Each topic/set stays linked in this order. Paragraphs appear at the start of each set. Identical complete sets will be skipped.':'Repeated questions will be skipped, even under a different topic; conflicting answers stop the import.');summary.hidden=false;save.disabled=false;form.dataset.portalDirty='true';requestId='csv_'+crypto.randomUUID().replaceAll('-','');}catch(e){error.textContent=e.message;error.hidden=false;}}
 async function loadCSV(readSource){if(working)return;if(who.pin)who.pin.value='';const subjectWasDisabled=subject.disabled;working=true;save.disabled=true;subject.disabled=file.disabled=kind.disabled=true;try{const topicData=await ctx.read({subjectId:subject.value});knownTopics=[...(topicData.topics||[]),...syllabusTopics(ctx.classId,subject.options[subject.selectedIndex]?.textContent)];topicAliases=topicData.topicAliases||{};source=await readSource();const discovered=parser()(source,{subjectId:subject.value,subjectName:subject.options[subject.selectedIndex]?.textContent,classId:ctx.classId,knownTopics,topicAliases,allowUnverifiedTopics:true}),verifiedTopics=await verifyCSVTopics(discovered,knownTopics);if(!verifiedTopics)throw Error('Topic verification cancelled. Choose the CSV again when ready.');topicMapping=verifiedTopics.topicMapping;approvedNewTopics=verifiedTopics.approvedNewTopics;validate();}catch(e){source='';rows=[];file.value='';preview.replaceChildren();summary.hidden=true;error.textContent=e.message;error.hidden=false;}finally{working=false;subject.disabled=subjectWasDisabled;file.disabled=kind.disabled=false;}}
 file.onchange=()=>{const selected=file.files[0];if(selected)return loadCSV(async()=>{
  if(selected.size>MCQ_CSV_MAX_BYTES)throw Error('Choose a CSV up to 2 MB.');
  return selected.text();
 });};
 if(ctx.classId==='X'&&ctx.principal){
  const prepared=()=>ctx.read({operation:'prepared-political-science'});
  const showError=e=>{error.textContent=e.message;error.hidden=false;};
  controls.append(button('Download Nitish Raj Sharma’s Political Science CSV',async()=>{
   try{
    const {csv,filename}=await prepared();
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=el('a');link.href=url;link.download=filename;link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
   }catch(e){showError(e);}
  }),button('Load Nitish Raj Sharma’s 50 Political Science MCQs',async()=>{
   if(working)return;
   error.hidden=true;
   try{
    const socialScience=[...subject.options].find(option=>option.textContent.toLowerCase().replace(/[^a-z]/g,'')==='socialscience');
    if(!socialScience)throw Error('Class X Social Science is unavailable.');
    kind.value='normal';kind.onchange();
    subject.value=socialScience.value;subject.onchange();
    const contributor=[...who.name.options].find(option=>/\bniti(?:sh|esh)\s+raj\s+sharma\b/i.test(option.textContent));
    if(!contributor)throw Error('Nitish Raj Sharma is unavailable in the Class X Social Science contributor list.');
    who.name.value=contributor.value;who.name.onchange();
    await loadCSV(async()=>(await prepared()).csv);
   }catch(e){showError(e);}
  }));
 }
 kind.onchange=()=>{if(who.pin)who.pin.value='';source='';rows=[];file.value='';preview.replaceChildren();summary.hidden=true;error.hidden=true;save.disabled=true;linkedNote.hidden=kind.value!=='linked';normalNote.hidden=kind.value==='linked';template.textContent=kind.value==='linked'?'Download linked CSV template':'Download CSV template';};subject.onchange=()=>{if(ctx.state.subjectId!==subject.value)ctx.state.selectedQuestions={};ctx.state.subjectId=subject.value;knownTopics=[];topicAliases={};who.refresh?.();validate();};who.name.onchange=()=>requestId='csv_'+crypto.randomUUID().replaceAll('-','');
 form.onsubmit=event=>{event.preventDefault();if(working||!rows.length)return;guarded(form,error,save,who.pin,async()=>{const inputs=[...form.querySelectorAll('input,select,button')].filter(input=>input!==save),disabled=inputs.map(input=>input.disabled);inputs.forEach(input=>input.disabled=true);try{const result=await ctx.submit('mcq-import-csv',{...who.values(),subjectId:subject.value,csvText:source,linkedSet:kind.value==='linked',topicMapping,approvedNewTopics,requestId,verified:true});if(result.skippedCount>0)window.alert(result.skippedCount+' repeated question(s) were NOT uploaded.\n'+result.addedCount+' new question(s) added.\nUploading the same CSV again will not add duplicate questions.');who.remember();form.dataset.portalDirty='false';ctx.state.subjectId=subject.value;ctx.state.success='CSV imported · '+result.addedCount+' questions added · '+result.skippedCount+' duplicates skipped.';ctx.navigate('bank');}finally{inputs.forEach((input,i)=>input.disabled=disabled[i]);}});};
}
