import {el,options} from './cbse-ui.js';
import {mcqContributors,mcqSubjects} from './cbse-mcq-model.js';
import {mcqCSVRowKey,parseMCQCSV} from './cbse-mcq-csv.js';
import {questionNode} from './cbse-mcq-print.js';
export function manageContributions(ctx,refresh,question=null){
 if(!ctx.principal)return;
 const dialog=el('dialog',undefined,'mcq-manage-dialog'),form=el('form',undefined,'mcq-contribution-form'),heading=el('h3',question?'Change contributor · '+question.id:'Manage contributions'),filters=el('div',undefined,'mcq-compact-details'),preview=el('section'),error=el('p',undefined,'notice error');error.hidden=true;error.setAttribute('role','alert');
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 const field=(label,name,tag='input')=>{const l=el('label',label),n=el(tag);n.name=name;l.append(n);filters.append(l);return n;};
 const source=field('Current contributor','manage-contributor','select'),date=field('Contribution date (India)','manage-date');date.type='date';
 const subjectId=question?.subjectId||ctx.state.subjectId||'',staff=mcqContributors(ctx.faculty,ctx.mission,ctx.classId,subjectId,mcqSubjects(ctx.draft,ctx.classId)[subjectId]);options(source,[['','All contributors'],['principal','Principal'],...staff.map(t=>[t.id,t.name])]);
 const code=field('Question code (optional)','manage-question');code.value=question?.id||'';if(question){code.readOnly=true;source.closest('label').hidden=date.closest('label').hidden=true;}
 const target=field('Credit contribution to','manage-credit','select');options(target,[['principal','My contribution (Principal)'],...staff.map(t=>[t.id,t.name])]);
 let historyId='',showDeleted=false;const history=el('section',undefined,'mcq-upload-history');const filterValues=()=>({historyId,subjectId:question?.subjectId||ctx.state.subjectId||'',contributorId:source.value,contributionDate:date.value,questionId:code.value.trim().toUpperCase()});let reviewed=null;
 function invalidate(){reviewed=null;preview.replaceChildren();save.disabled=remove.disabled=true;}
 for(const field of [source,date,code])field.addEventListener('input',()=>{historyId='';history.querySelectorAll('[data-selected]').forEach(row=>row.dataset.selected='false');invalidate();});
 const load=button('Preview matching questions',async()=>{load.disabled=true;error.hidden=true;invalidate();try{const filters=filterValues(),result=await ctx.submit('mcq-manage-preview',filters);if(JSON.stringify(filters)!==JSON.stringify(filterValues()))return;reviewed={...filters,expectedRevision:result.revision,questionIds:result.questions.map(q=>q.id)};preview.append(el('h4',result.questions.length+' matching questions'),el('p','Check this list before changing the contributor or deleting. Saved QPs and scores remain unchanged. Permanent question IDs are not reset.'));for(const [i,q]of result.questions.entries()){const card=el('section',undefined,'mcq-review-card');card.append(el('strong',q.id+' · '+q.contributorName),questionNode(document,q,i));preview.append(card);}save.disabled=remove.disabled=!result.questions.length;}catch(e){error.textContent=e.message;error.hidden=false;}finally{load.disabled=false;}});
 async function loadHistory(){history.replaceChildren(el('h4','Contribution history'),el('p','Loading uploads…'));try{const data=await ctx.submit('mcq-contribution-history',{subjectId});if(!dialog.isConnected)return;history.replaceChildren(el('h4','Contribution history'),el('p','Select an upload below to review its questions, then change contributor or delete. Dates and times are shown in India time.','muted'));const visibility=el('label',undefined,'mcq-history-visibility'),toggle=el('input');toggle.type='checkbox';toggle.name='mcq-show-deleted-uploads';toggle.checked=showDeleted;toggle.onchange=()=>{showDeleted=toggle.checked;loadHistory();};visibility.append(toggle,el('span','Show deleted uploads'));history.append(visibility);const uploads=data.uploads.filter(upload=>showDeleted||upload.activeCount>0);if(!uploads.length)history.append(el('p',data.uploads.length?'No active contribution uploads. Deleted uploads are hidden.':'No contribution history for this class and subject.'));const scroll=el('div',undefined,'table-scroll'),table=el('table'),head=el('thead'),labels=el('tr');for(const label of ['Date / time','Contributor / uploaded by','Topics','Questions','Select'])labels.append(el('th',label));head.append(labels);table.append(head);const body=el('tbody');for(const upload of uploads){const row=el('tr');row.dataset.historyId=upload.id;row.dataset.selected='false';const time=upload.createdAt!==null?new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(upload.createdAt)):'Date not recorded';row.append(el('td',time),el('td',upload.contributorNames.join(', ')+' · Uploaded by '+upload.uploadedByName),el('td',upload.topics.join(' · ')||'Mixed'),el('td',upload.activeCount+' available · '+upload.deletedCount+' deleted · '+upload.totalCount+' total'));const cell=el('td'),select=button(upload.activeCount?'Select / preview':'All deleted',()=>{if(load.disabled)return;invalidate();source.value='';date.value='';code.value='';historyId=upload.id;history.querySelectorAll('[data-selected]').forEach(r=>r.dataset.selected=String(r===row));load.click();});select.disabled=!upload.activeCount;cell.append(select);row.append(cell);body.append(row);}table.append(body);scroll.append(table);if(uploads.length)history.append(scroll);history.append(button('Refresh history',()=>{historyId='';invalidate();loadHistory();}));}catch(e){history.replaceChildren(el('h4','Contribution history'),el('p',e.message,'notice error'),button('Retry history',loadHistory));}}
 async function apply(operation){if(!reviewed)return;const deleting=operation==='mcq-contribution-delete',count=reviewed.questionIds.length;if(!window.confirm(deleting?'Delete these '+count+' questions from the bank? Saved QPs and scores will remain.':'Credit these '+count+' questions to '+target.selectedOptions[0].textContent+'?'))return;const controls=[...form.querySelectorAll('input,select,button')],disabled=controls.map(n=>n.disabled),activeButton=deleting?remove:save,label=activeButton.textContent;controls.forEach(n=>n.disabled=true);activeButton.textContent=deleting?'Deleting '+count+' questions…':'Saving contributor…';error.hidden=true;try{const result=await ctx.submit(operation,{...reviewed,creditContributorId:target.value,requestId:'manage_'+crypto.randomUUID().replaceAll('-','')});await refresh();dialog.close();window.alert(result.changedCount+' question(s) '+(deleting?'deleted from the bank.':'credited to '+target.selectedOptions[0].textContent+'.'));}catch(e){error.textContent=e.message;error.hidden=false;invalidate();error.scrollIntoView({block:'center'});}finally{controls.forEach((n,i)=>n.disabled=disabled[i]);activeButton.textContent=label;save.disabled=remove.disabled=!reviewed;}}
 const actions=el('div',undefined,'actions'),save=button('Save contributor change',()=>apply('mcq-contribution-credit')),remove=button('Delete matching questions',()=>apply('mcq-contribution-delete'));remove.classList.add('danger');save.disabled=remove.disabled=true;actions.append(save,remove);form.onsubmit=e=>e.preventDefault();form.append(history,filters,load,error,actions,preview);if(!question&&ctx.classId==='X'&&mcqSubjects(ctx.draft,ctx.classId)[subjectId]?.toLowerCase().replace(/[^a-z]/g,'')==='socialscience'){
  const shortcut=button('Reassign Nitish Raj Sharma’s 50 questions',async()=>{
   shortcut.disabled=true;
   error.hidden=true;
   try{
    const contributor=staff.filter(person=>/\bnit(?:i|e)sh\s+raj\s+sharma\b/i.test(person.name));
    if(contributor.length!==1)throw Error('Could not identify a unique Nitish Raj Sharma contributor profile.');
    const {csv}=await ctx.read({operation:'prepared-political-science'});
    const questionSignature=rows=>JSON.stringify(rows.map(mcqCSVRowKey).sort());
    const expected=questionSignature(parseMCQCSV(csv,{classId:'X',subjectId,subjectName:'Social Science',allowUnverifiedTopics:true}));
    const {uploads}=await ctx.submit('mcq-contribution-history',{subjectId});
    const matches=[];
    for(const upload of uploads.filter(row=>row.activeCount===50&&row.totalCount===50&&row.contributorNames.length===1&&row.contributorNames[0]==='Principal')){
     const selection={historyId:upload.id,subjectId,contributorId:'principal'};
     const candidate=await ctx.submit('mcq-manage-preview',selection);
     if(questionSignature(candidate.questions)===expected)matches.push(selection);
    }
    if(matches.length!==1)throw Error('Could not find one exact Principal upload matching these 50 questions. Use Contribution history to review the batch.');
    historyId=matches[0].historyId;source.value='principal';date.value='';code.value='';
    target.value=contributor[0].id;
    // Recheck the match at the revision that will be sent to the existing reassignment operation.
    invalidate();
    const filters=filterValues(),result=await ctx.submit('mcq-manage-preview',filters);
    if(questionSignature(result.questions)!==expected)throw Error('The selected batch changed. Try again.');
    reviewed={...filters,expectedRevision:result.revision,questionIds:result.questions.map(row=>row.id)};
    await apply('mcq-contribution-credit');
   }catch(e){error.textContent=e.message;error.hidden=false;}
   finally{shortcut.disabled=false;}
  });
  form.prepend(shortcut);
 }
 dialog.append(button('Close',()=>dialog.close()),heading,form);document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();if(question)history.hidden=true;else loadHistory();
}
