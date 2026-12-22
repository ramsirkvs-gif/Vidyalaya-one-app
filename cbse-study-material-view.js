import {el,options} from './cbse-ui.js';
import {downloadStudyMaterialRegister} from './cbse-study-material-print.js';

export function renderStudyMaterial(parent,{read}){
 const filters=el('div',undefined,'result-filters');
 const classLabel=el('label','Class'),classInput=el('select');
 const subjectLabel=el('label','Subject'),subjectInput=el('select');
 classLabel.append(classInput);
 subjectLabel.append(subjectInput);
 filters.append(classLabel,subjectLabel);
 options(classInput,[['X','Class X'],['XII','Class XII']],'X');
 options(subjectInput,[['','Select subject']]);

 const status=el('p'),download=el('button','Download student signature sheet (PDF)');
 status.setAttribute('role','status');
 download.type='button';
 download.disabled=true;
 const upload=el('a','Upload signed sheet and distribution group photo to Google Drive','button');
 Object.assign(upload,{
  href:'https://drive.google.com/drive/folders/1OhWmofbDO02G8kaSnZu41PdSGQMOLl22',
  target:'_blank',
  rel:'noopener noreferrer'
 });
 const actions=el('div',undefined,'study-material-report-actions');
 actions.append(download,upload);
 parent.append(el('h2','Study Material Distribution'),filters,actions,status);
 let sequence=0,downloading=false;

 async function loadSubjects(){
  const ticket=++sequence;
  options(subjectInput,[['','Select subject']]);
  subjectInput.disabled=download.disabled=true;
  status.textContent='Loading subjects…';
  try{
   const {subjects}=await read({classId:classInput.value,rosterOnly:true});
   if(ticket!==sequence||!parent.isConnected)return;
   options(subjectInput,[['','Select subject'],...subjects]);
   subjectInput.disabled=!subjects.length;
   status.textContent=subjects.length?'':'No subjects are available for this class.';
  }catch(error){
   if(ticket===sequence&&parent.isConnected)status.textContent=error.message;
  }
 }

 classInput.onchange=loadSubjects;
 subjectInput.onchange=()=>{download.disabled=!subjectInput.value;status.textContent='';};
 download.onclick=async()=>{
  if(!subjectInput.value||downloading)return;
  const classId=classInput.value,subject=subjectInput.value,label=subjectInput.selectedOptions[0].textContent;
  downloading=true;
  classInput.disabled=subjectInput.disabled=download.disabled=true;
  status.textContent='Preparing PDF…';
  try{
   const {students}=await read({classId,subject,rosterOnly:true});
   if(!parent.isConnected)return;
   if(!students.length)throw Error('No students are registered for this subject.');
   await downloadStudyMaterialRegister({classId,subject:label,students});
   status.textContent='PDF downloaded.';
  }catch(error){status.textContent=error.message;}
  finally{
   downloading=false;
   classInput.disabled=subjectInput.disabled=false;
   download.disabled=!subjectInput.value;
  }
 };
 void loadSubjects();
}
