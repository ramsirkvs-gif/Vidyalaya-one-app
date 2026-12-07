import {primaryStaffEntry} from './cbse-primary-roster.js';
import {rollNameKey,secondaryStaffEntry} from './cbse-roll-call-roster.js';

// Samagam CT / Co-CT report supplied on 7 December 2026. Staff codes are omitted.
export const SAMAGAM_ROLE_REVISION='2026-12-07';
export const samagamTeacherRoles=[
 ["BV3", "A", "MEENA CHETTRY", "KIME MUNI"],
 ["I", "A", "RALLO RIPA", "BHAIRVI YADAV"],
 ["I", "B", "BHAIRVI YADAV", "RALLO RIPA"],
 ["I", "C", "AARUSHI BATRA", "Bengia Yapi"],
 ["I", "D", "Bengia Yapi", "AARUSHI BATRA"],
 ["II", "A", "PRIYANKA GUPTA", "ANJALI"],
 ["II", "B", "ANJALI", "PRIYANKA GUPTA"],
 ["II", "C", "PUNYO RINYO", "ANNU KUMARI"],
 ["II", "D", "ANNU KUMARI", "PUNYO RINYO"],
 ["III", "A", "CHANDRA PRAKASH JILEWA", "PANKAJ PANDEY"],
 ["III", "B", "SMRITI", "SANKHIL WILLIAM LAMKANG"],
 ["III", "C", "SUSHIL", "SUYASH PATEL"],
 ["III", "D", "KIRTIKA", "GIRRAJ PRASAD MEENA"],
 ["IV", "A", "ADESH CHOUDHARY", "SONI"],
 ["IV", "B", "SHANTI", "PREETI"],
 ["IV", "C", "SANKHIL WILLIAM LAMKANG", "POORAN"],
 ["IV", "D", "TUSHAR", "POORAN MAL MEENA"],
 ["V", "A", "SUYASH PATEL", "SUSHIL"],
 ["V", "B", "PREETI", "TUSHAR"],
 ["V", "C", "POORAN", "ANIL KUMAR"],
 ["V", "D", "SONI", "ADESH CHOUDHARY"],
 ["VI", "A", "M. T. Munya", "SURAJ DAHAL"],
 ["VI", "B", "GOCHAM YAGOM", "SURAJ DAHAL"],
 ["VI", "C", "JITENDER PAUL", "DEVA RAM"],
 ["VI", "D", "AJAY KUMAR CHAUBEY", "Bikash Jyoti Das"],
 ["VII", "A", "SANTOSH KUMAR YADAV", "DEVENDRA KUMAR MEENA"],
 ["VII", "B", "DEVENDRA KUMAR MEENA", "Bikash Jyoti Das"],
 ["VII", "C", "NITISH RAJ SHARMA", "M. T. Munya"],
 ["VII", "D", "VANDANA UMANG", "Bharat Lal Meena"],
 ["VIII", "A", "VANSHITA SHARMA", "RAJEN KUMAR"],
 ["VIII", "B", "Ajay Pratap Singh Chauhan", "SANTOSH KUMAR YADAV"],
 ["VIII", "C", "Ranjan chetry", "Ajay Pratap Singh Chauhan"],
 ["VIII", "D", "DEVA RAM", "RAJEN KUMAR"],
 ["IX", "A", "ABHISHEK SINGH", "SWETA KESTWAL"],
 ["IX", "B", "Jyoti Verma", "GAURAV SINGH"],
 ["IX", "C", "DIPTI SINGH", "NITISH RAJ SHARMA"],
 ["IX", "D", "SWETA KESTWAL", "ABHISHEK SINGH"],
 ["X", "A", "GAURAV SINGH", "Jyoti Verma"],
 ["X", "B", "Bharat Lal Meena", "MONIKA YADAV"],
 ["X", "C", "PRIYANKA MEHTA", "VANDANA UMANG"],
 ["X", "D", "MONIKA YADAV", "AVINASH SINGH"],
 ["XI", "A", "SANTOSH KUMAR VERMA", "LAISHRAM GANGA DEVI"],
 ["XI", "B", "LAISHRAM GANGA DEVI", "PRAGNYA PRIYAMBADA"],
 ["XI", "C", "SUNIL KUMAR", "Techi Yazar"],
 ["XI", "D", "SATISH KUMAR MEENA", "Partha Protim Borah"],
 ["XI", "E", "Lenjing Gete", "Partha Protim Borah"],
 ["XII", "A", "SUSHIL KUMAR", "PRAGNYA PRIYAMBADA"],
 ["XII", "B", "PRAGNYA PRIYAMBADA", "SUSHIL KUMAR"],
 ["XII", "C", "EJUM TAIPODIA ZIRDO", "Techi Yazar"],
 ["XII", "D", "RAMESH YADAV", "PARAMVEER MEENA"],
 ["XII", "E", "DR. MOHAN SINGH RAJPUT", "PARAMVEER MEENA"],
];

const aliases={
 RALLORIPA:'RALORIPA',JITENDERPAUL:'JITENDRAPAUL',
 SANTOSHKUMARVERMA:'SKVERMA',EJUMTAIPODIAZIRDO:'ETZIRDO',
 PARTHAPROTIMBORAH:'PARTHAPBORAH',AJAYPRATAPSINGHCHAUHAN:'AJAYPRATAPSINGHC',
 LAISHRAMGANGADEVI:'LGANGADEVI',AVINASH:'AVINASHBIBEK'
};
function staffKey(person,primary){
 const raw=rollNameKey(person.name),name=aliases[raw]||raw;
 const entry=primary?primaryStaffEntry({...person,name:name===raw?person.name:name,wing:'primary'}):
  secondaryStaffEntry(person)||secondaryStaffEntry({name});
 return entry?(primary?'primary:':'secondary:')+entry.serial:name;
}

export function linkSamagamRoles(staff){
 const active=Object.entries(staff||{}).filter(([,person])=>person.status==='active');
 return samagamTeacherRoles.map(([classId,section,ct,coCT])=>{
  const primary=['BV3','I','II','III','IV','V'].includes(classId);
  const link=name=>{
   const key=staffKey({name},primary);
   return active.filter(([,person])=>staffKey(person,primary)===key).map(([id])=>id);
  };
  return {classId,section,ct:link(ct),coCT:link(coCT)};
 });
}
