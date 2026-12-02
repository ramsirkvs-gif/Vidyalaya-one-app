import {primaryStaffEntry} from './cbse-primary-roster.js';
import {openPrincipalNOCs} from './cbse-roll-call-model.js';
import {afternoonLeaveExemption} from './cbse-roll-call-leave.js';
import {renderRollObjectionForm} from './cbse-roll-objection-form.js';
import {el,options} from './cbse-ui.js';
import {rollNameKey,rollSettingsRoster,secondaryStaffEntry} from './cbse-roll-call-roster.js';
import {rollTimestamp} from './cbse-roll-call-time.js';
async function readClassTeacherList(file){
 if(file.size>5_000_000)throw Error('Choose a CT / Co-CT report PDF up to 5 MB.');
 const pdfjs=await import('./vendor/pdfjs/pdf.min.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
 const task=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false});
 try{
  const doc=await task.promise,names=new Map();
  if(doc.numPages>20)throw Error('Choose a report of up to 20 pages.');
  let hasHeaders=false;
  for(let index=1;index<=doc.numPages;index++){
   const page=await doc.getPage(index),items=(await page.getTextContent()).items;
   hasHeaders||=items.some(item=>item.str?.trim()==='Co Class Teacher')&&items.some(item=>item.str?.trim()==='Class Teacher');
   for(const item of items){
    const match=item.str?.match(/^((?:CS|EP)\.\d+)\s*-\s*([^/]+)/i);
    if(match)names.set(match[1],match[2].trim());
   }
   page.cleanup();
  }
  if(!hasHeaders||!names.size)throw Error('Choose the KVS report with Class Teacher and Co Class Teacher columns.');
  return [...names.values()];
 }finally{await task.destroy();}
}

function sameStaffName(a,b){
 const aliases={RALLORIPA:'RALORIPA',JITENDERPAUL:'JITENDRAPAUL',EJUMTAIPODIAZIRDO:'ETZIRDO'};
 const normalize=name=>{const key=rollNameKey(name);return aliases[key]||key;};
 if(normalize(a)===normalize(b))return true;
 const primary=primaryStaffEntry({name:a}),secondary=secondaryStaffEntry({name:a});
 return !!(primary&&primary===primaryStaffEntry({name:b})||secondary&&secondary===secondaryStaffEntry({name:b}));
}

export function renderPrincipalHolds(parent,{data,api,run,refresh,showOpen=true}){
 const section=el('section');section.append(el('h3','Place afternoon NOC hold'),el('p','Hold selected employees or all employees in either or both wings. Attendance is still recorded. They must meet the Principal before leaving the Vidyalaya. Holds apply to the date they are placed.'));
 const form=el('form');form.dataset.portalTrackDirty='true';const field=(label,name,type='text')=>{const wrap=el('label',label),n=el(type==='select'?'select':'input');n.name=name;if(type!=='select')n.type=type;wrap.append(n);form.append(wrap);return n;};
 const wing=field('Wing','principal-hold-wing','select');options(wing,[['','Both wings'],['primary','Primary wing'],['secondary','Secondary wing']]);
 const mode=field('Hold applies to','principal-hold-mode','select');options(mode,[['selected','Selected employees'],['all','All employees in chosen wing(s)']]);
 const search=field('Search employees','principal-hold-search','search'),picks=el('div',undefined,'roll-employee-picks'),count=el('p');count.setAttribute('role','status');form.append(picks,count);
 const roster=rollSettingsRoster(data.staff||{});
 const eligible=roster.filter(p=>p.id&&!afternoonLeaveExemption(data.rollCall,p.ids,data.serverDate));
 const checks=new Map();for(const p of eligible){const label=el('label'),check=el('input');check.type='checkbox';check.value=p.id;check.name='principal-hold-target';label.append(check,el('span',p.name+' · '+p.wing));label.dataset.wing=p.wing;label.dataset.name=p.name.toLowerCase();picks.append(label);checks.set(p.id,check);}
 const importPanel=el('details'),report=el('input'),importStatus=el('p');
 report.type='file';report.accept='.pdf,application/pdf';
 const reportLabel=el('label','Updated KVS CT / Co-CT report PDF');reportLabel.append(report);
 importStatus.setAttribute('role','status');
 importPanel.append(el('summary','Select CTs and Co-CTs from an updated report'),reportLabel,importStatus);
 form.insertBefore(importPanel,picks);
 report.onchange=()=>{
  const file=report.files[0];if(!file)return;
  report.value='';
  run(async()=>{
   importStatus.textContent='Reading teacher names…';
   try{
    const names=await readClassTeacherList(file);
    wing.value='';mode.value='selected';search.value='';
    for(const check of checks.values())check.checked=false;
    const unmatched=[],ambiguous=[],exempt=[],unlinked=[];
    for(const name of names){
     const matches=roster.filter(person=>sameStaffName(name,person.name)||person.ids.some(id=>sameStaffName(name,data.staff[id]?.name||'')));
     if(!matches.length){unmatched.push(name);continue;}
     if(matches.length>1){ambiguous.push(name);continue;}
     const [person]=matches;
     if(!person.id){unlinked.push(name);continue;}
     if(!checks.has(person.id)){exempt.push(name);continue;}
     checks.get(person.id).checked=true;
    }
    form.dataset.portalDirty='true';
    update();
    const notes=[
     ['No matching staff record',unmatched],['More than one matching record',ambiguous],
     ['Profile setup needed',unlinked],['Afternoon leave or OD exemption',exempt]
    ];
    importStatus.replaceChildren(el('strong',count.textContent+'. Review before placing the hold.'));
    for(const [label,entries] of notes)if(entries.length)importStatus.append(el('div',label+' · '+entries.join(', ')));
   }catch(error){importStatus.textContent=error.message;}
  });
 };
 const remark=field('Pending task / reason (maximum 120 characters)','principal-hold-remark');remark.maxLength=120;remark.required=true;remark.value='Meet Principal before leaving';
 const save=el('button','Place Principal hold');save.type='submit';form.append(save);
 const groupForm=el('div');
 const place=values=>run(async()=>{await api({action:'roll-call-principal',rollOperation:'principal-hold',...values});form.dataset.portalDirty='false';await refresh();});
 renderRollObjectionForm(groupForm,{staff:data.staff,wing:'secondary',hold:true,rollCall:data.rollCall,date:data.serverDate,assignments:data.rollCall?.objectionAssignments,onSubmit:values=>place({...values,targetMode:'selected'})});const update=()=>{const grouped=wing.value==='secondary'&&mode.value==='selected';importPanel.hidden=mode.value==='all';groupForm.hidden=!grouped;picks.hidden=grouped||mode.value==='all';remark.parentElement.hidden=save.hidden=grouped;remark.disabled=grouped;count.hidden=grouped;search.parentElement.hidden=picks.hidden;for(const label of picks.children)label.hidden=!!(wing.value&&label.dataset.wing!==wing.value)||!label.dataset.name.includes(search.value.trim().toLowerCase());count.textContent=mode.value==='all'?'All eligible employees in the chosen wing(s) will be held. Afternoon leave and OD exemptions are skipped.':[...checks.values()].filter(c=>c.checked).length+' employees selected';};wing.onchange=()=>{for(const c of checks.values())c.checked=false;update();};mode.onchange=search.oninput=update;form.oninput=()=>{form.dataset.portalDirty='true';update();};update();
 form.onsubmit=e=>{e.preventDefault();if(!groupForm.hidden)return;const targets=[...checks].filter(([,c])=>c.checked).map(([id])=>id);if(mode.value==='selected'&&!targets.length){count.textContent='Select at least one employee.';return;}if(mode.value==='all'&&!confirm('Place a departure hold on all eligible employees in '+(wing.value||'both')+' wing(s)?'))return;place({targetMode:mode.value,wing:wing.value,targets,remark:remark.value});};section.append(form,groupForm);
 if(!showOpen){parent.append(section);return;}
 const open=openPrincipalNOCs(data.rollCall?.objections,data.serverDate);section.append(el('h4','Open Principal holds ('+open.length+')'));for(const[id,o]of open){const card=el('article',undefined,'roll-status-card');card.append(el('strong',o.name),el('p',o.remark),el('small',rollTimestamp(o.createdAt)));const release=el('button','Release hold / grant NOC');release.type='button';release.onclick=()=>run(async()=>{await api({action:'roll-call-principal',rollOperation:'clear',objectionId:id});await refresh();});card.append(release);section.append(card);}parent.append(section);
}
