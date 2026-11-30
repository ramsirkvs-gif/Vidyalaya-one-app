import {createHash} from 'node:crypto';
import {verifiedCounts} from './task-attendance-november-2026-data.js';

export function novemberReportKey(classId,section,name,months){
 const normalizedName=String(name||'').normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu,'');
 return createHash('sha256').update(JSON.stringify([
  'KVS-2026-11-29',classId,String(section||'').toUpperCase(),normalizedName,...months
 ])).digest('hex');
}

export function verifiedNovemberCounts(person,months){
 if(!person||!Number.isFinite(months?.[0])||!Number.isFinite(months?.[1]))return null;
 const values=verifiedCounts[novemberReportKey(person.classId,person.section,person.name,months)];
 return values?{attended:values[0],working:values[1]}:null;
}
