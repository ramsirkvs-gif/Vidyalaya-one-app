import {ATTENDANCE_EVIDENCE_LIMIT,ATTENDANCE_EVIDENCE_MB} from '../cbse-task-attendance-model.js';
import {createHash,randomUUID} from 'node:crypto';
import {driveAuthorization} from './task-signed-slip-drive.js';

function evidenceMime(bytes){
 return bytes.subarray(0,5).toString()==='%PDF-'&&bytes.subarray(-1024).includes('%%EOF')?'application/pdf':
  bytes.subarray(0,3).toString('hex')==='ffd8ff'?'image/jpeg':
  bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'image/png':'';
}

function prepareEvidence(value){
 const {name,encoded}=value||{};
 if(typeof name!=='string'||name.length>120||typeof encoded!=='string'||encoded.length>Math.ceil(ATTENDANCE_EVIDENCE_LIMIT/3)*4)
  throw Error(`Choose a PDF, JPEG or PNG up to ${ATTENDANCE_EVIDENCE_MB} MB.`);
 const bytes=Buffer.from(encoded,'base64');
 const mime=evidenceMime(bytes);
 if(!mime||bytes.length>ATTENDANCE_EVIDENCE_LIMIT||bytes.toString('base64')!==encoded)throw Error(`Choose a valid PDF, JPEG or PNG up to ${ATTENDANCE_EVIDENCE_MB} MB.`);
 const safeName=name.replace(/[\x00-\x1f\\/:*?"<>|]/g,' ').trim()||'Attendance evidence';
 return {bytes,mime,safeName};
}

export async function checkAttendanceDrive(folder,{env=process.env,fetchImpl=fetch}={}){
 const signal=AbortSignal.timeout(15000),headers=await driveAuthorization(env,fetchImpl,signal);
 const params=new URLSearchParams({supportsAllDrives:'true',fields:'mimeType,capabilities(canAddChildren)'});
 const response=await fetchImpl('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(folder)+'?'+params,{headers,signal});
 if(!response.ok)throw Error('Google authorized the connection, but the configured evidence folder could not be opened. Check the folder link and account permissions.');
 const info=await response.json();
 if(info.mimeType!=='application/vnd.google-apps.folder'||!info.capabilities?.canAddChildren)
  throw Error('Grant the connected Google account permission to add files to the Task 6 evidence folder.');
 return {ready:true};
}

export async function uploadAttendanceFiles(values,{folder,key},{env=process.env,fetchImpl=fetch}={}){
 if(!Array.isArray(values)||values.length<1||values.length>5)throw Error('Choose up to five evidence files.');
 const files=values.map(prepareEvidence);
 if(files.reduce((sum,file)=>sum+file.bytes.length,0)>ATTENDANCE_EVIDENCE_LIMIT)throw Error(`Evidence files must total ${ATTENDANCE_EVIDENCE_MB} MB or less.`);
 const signal=AbortSignal.timeout(25000),headers=await driveAuthorization(env,fetchImpl,signal);
 return Promise.all(files.map((file,index)=>uploadFile(file,folder,values.length===1?key:key+'|'+index,headers,signal,fetchImpl)));
}
async function uploadFile({bytes,mime,safeName},folder,key,headers,signal,fetchImpl){
 const digest=createHash('sha256').update(key).update(bytes).digest('hex');
 const files='https://www.googleapis.com/drive/v3/files';
 const query=new URLSearchParams({q:"'"+folder+"' in parents and trashed = false and appProperties has { key='attendanceEvidence' and value='"+digest+"' }",fields:'files(id)',supportsAllDrives:'true',includeItemsFromAllDrives:'true'});
 const previous=await fetchImpl(files+'?'+query,{headers,signal});
 if(!previous.ok)throw Object.assign(Error('Could not check the attendance evidence folder. Verify its Drive permissions.'),{status:502});
 let id=(await previous.json()).files?.[0]?.id;
 if(!id){
  const boundary='attendance-'+randomUUID();
  const metadata={name:safeName,mimeType:mime,parents:[folder],appProperties:{attendanceEvidence:digest}};
  const body=Buffer.concat([Buffer.from('--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(metadata)+'\r\n--'+boundary+'\r\nContent-Type: '+mime+'\r\n\r\n'),bytes,Buffer.from('\r\n--'+boundary+'--\r\n')]);
  const saved=await fetchImpl('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id',{
   method:'POST',headers:{...headers,'Content-Type':'multipart/related; boundary='+boundary},signal,body
  });
  if(!saved.ok)throw Object.assign(Error('Drive rejected the evidence upload. Check folder permissions and retry.'),{status:502});
  id=(await saved.json()).id;
 }
 if(typeof id!=='string'||!/^[-\w]+$/.test(id))throw Object.assign(Error('Drive did not confirm the evidence upload.'),{status:502});
 return {name:safeName,url:'https://drive.google.com/open?id='+id};
}

export async function readAttendanceEvidence(attachment,{env=process.env,fetchImpl=fetch}={}){
 const id=/^https:\/\/drive\.google\.com\/open\?id=([\w-]{1,150})$/.exec(attachment.url)?.[1];
 if(!id)throw Error('The saved evidence link is invalid.');
 const signal=AbortSignal.timeout(25000),headers=await driveAuthorization(env,fetchImpl,signal);
 const response=await fetchImpl('https://www.googleapis.com/drive/v3/files/'+id+'?alt=media&supportsAllDrives=true',{headers,signal});
 if(!response.ok)throw Error('Could not open the evidence from Drive.');
 const reader=response.body.getReader(),chunks=[];
 let size=0;
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  size+=value.byteLength;
  if(size>ATTENDANCE_EVIDENCE_LIMIT){
   await reader.cancel();
   throw Error('The saved file exceeds the Task 6 evidence size limit.');
  }
  chunks.push(value);
 }
 const bytes=Buffer.concat(chunks,size),mime=evidenceMime(bytes);
 if(!mime)throw Error('The saved file is not a supported PDF, JPEG or PNG.');
 return {name:attachment.name,mime,encoded:bytes.toString('base64')};
}
