import {primaryStaffEntry} from '../cbse-primary-roster.js';
import {rollNameKey,secondaryStaffEntry} from '../cbse-roll-call-roster.js';

// Combined staff seniority order supplied by the Principal from KV Today.
const rows=[
 ['Dr. RAMKUMAR SINGH SIKARWAR','Principal'],
 ['Mrs. EJUM TAIPODIA ZIRDO','PGT-English',['E.T. Zirdo']],
 ['Mr. PARAMVEER MEENA','PGT-English'],
 ['Mr. RAMESH YADAV','PGT-History'],
 ['Mr. SANTOSH KUMAR VERMA','PGT-Mathematics',['S.K. Verma']],
 ['Mr. SATISH KUMAR MEENA','PGT-Geography'],
 ['Mr. SUNIL KUMAR','PGT-Commerce'],
 ['Dr. MOHAN SINGH RAJPUT','PGT-Hindi'],
 ['Mr. SUSHIL KUMAR','PGT-Physics'],
 ['Mrs. PRAGNYA PRIYAMBADA','PGT-Biology'],
 ['Ms. TECHI YAZAR','PGT-Economics'],
 ['Mr. PARTHA PROTIM BORAH','PGT-Computer Science',['Partha P. Borah','Parth Bora']],
 ['Ms. LAISHRAM GANGA DEVI','PGT-Chemistry',['L. Ganga Devi']],
 ['Mr. LENJING GETE','PGT-Political Science'],
 ['Mr. MICHI LODER','PGT-Physics',['Michi Looder']],
 ['Mr. NAGENDRA RAI','PGT-Chemistry'],
 ['Mr. AMAN MANDAL','PGT-Computer Science',['Amal Mandal']],
 ['Mr. BHARAT LAL MEENA','TGT-Hindi'],
 ['Mr. AJAY KUMAR CHAUBEY','TGT-Physical & Health Education'],
 ['Mr. JITENDER PAUL','TGT-Work Education'],
 ['Mr. SANTOSH KUMAR YADAV','TGT-Sanskrit'],
 ['Mr. ABHISHEK SINGH','TGT-English'],
 ['Mrs. SWETA KESTWAL','TGT-English'],
 ['Mrs. VANSHITA SHARMA','TGT-Art Education'],
 ['Mrs. PRIYANKA MEHTA','TGT-Mathematics'],
 ['Mr. AJAY PRATAP SINGH CHAUHAN','TGT-Social Studies',['Ajay Pratap Singh','Ajaya Pratap Singh','Ajay Pratap Singh C.']],
 ['Mr. DEVENDRA KUMAR MEENA','TGT-Hindi'],
 ['Ms. DIPTI SINGH','TGT-Hindi'],
 ['Mr. GAURAV SINGH','TGT-Social Studies'],
 ['Mr. DEVA RAM','TGT-Social Studies'],
 ['Mrs. JYOTI VERMA','TGT-Science'],
 ['Ms. MONIKA YADAV','TGT-Science',['Monika']],
 ['Mr. NITISH RAJ SHARMA','TGT-Social Studies',['Nitesh Raj Sharma']],
 ['Ms. VANDANA UMANG','TGT-Science'],
 ['Ms. M. T. MUNYA','TGT-English'],
 ['Mr. BIKASH JYOTI DAS','TGT-Mathematics',['Bikas Jyoti Das']],
 ['Mr. RANJAN CHETRY','TGT-Mathematics'],
 ['Mr. RAJEN KUMAR','TGT-Mathematics'],
 ['Mr. SURAJ DAHAL','TGT-Sanskrit'],
 ['Ms. GOCHAM YAGOM','TGT-English'],
 ['Mr. SAMIRAN BORAGOHAIN','Sports Coach'],
 ['Mr. TADO KARNYIK','Sports Coach'],
 ['Ms. TAGE YASUNG','Yoga Instructor'],
 ['Ms. BAMANG MEHA','Counsellor'],
 ['Ms. TAILYANG YASUNG','Special Educator'],
 ['Ms. ZEEMI GIASING TAMIN','Nurse'],
 ['Mr. AVINASH SINGH','Computer Instructor',['Avinash','Avinash/Bibek']],
 ['Mr. TAKEN LUCHI','Computer Instructor'],
 ['Mr. POKLI KAYI','Vocational Instructor'],
 ['Mr. ROTHASH','Headmaster',['Rohtash']],
 ['Mr. POORAN MAL MEENA','PRT'],
 ['Mr. GIRRAJ PRASAD MEENA','PRT'],
 ['Mr. ANIL KUMAR','PRT'],
 ['Mr. POORAN','PRT'],
 ['Mr. SUSHIL','PRT'],
 ['Mr. CHANDRA PRAKASH JILEWA','PRT'],
 ['Mr. SANKHIL WILLIAM LAMKANG','PRT'],
 ['Ms. PREETI','PRT'],
 ['Ms. AARUSHI BATRA','PRT'],
 ['Ms. KIRTIKA','PRT'],
 ['Mrs. SONI','PRT'],
 ['Mr. SUYASH PATEL','PRT'],
 ['Mrs. SMRITI','PRT'],
 ['Mr. ADESH CHOUDHARY','PRT'],
 ['Mrs. ANNU KUMARI','PRT'],
 ['Ms. SHANTI','PRT'],
 ['Ms. ANJALI','PRT'],
 ['Ms. BHAIRVI YADAV','PRT'],
 ['Mr. TUSHAR','PRT'],
 ['Ms. PRIYANKA GUPTA','PRT'],
 ['Ms. RALLO RIPA','PRT'],
 ['Mr. PANKAJ PANDEY','PRT'],
 ['Ms. PUNYO RINYO','PRT'],
 ['Ms. BENGIA YAPI','PRT'],
 ['Ms. MEENA CHETTRY','Balvatika Teacher'],
 ['Ms. KIME MUNI','Balvatika Teacher'],
 ['Mr. BIBEK KUMAR DUBEY','Computer Instructor'],
 ['Ms. SONAM KUMARI','Music/Dance Coach'],
 ['Mr. PANJIB SARKAR','Art/Craft Coach']
];

export function ppcStaffRoster(staff){
 const profiles=Object.entries(staff);
 const claimed=new Set();
 return rows.map(([name,designation,aliases=[]],index)=>{
  const serial=index+1;
  const regular=serial<=10||serial>=18&&serial<=34||serial>=50&&serial<=69;
  const names=new Set([name,...aliases].map(rollNameKey));
  const primary=serial>=50?primaryStaffEntry({name,designation}):null;
  const secondary=serial<50?secondaryStaffEntry({name}):null;
  const matches=profiles.filter(([id,person])=>!claimed.has(id)&&(
   names.has(rollNameKey(person.name))||
   primary&&primaryStaffEntry(person)?.serial===primary.serial||
   secondary&&secondaryStaffEntry(person)?.serial===secondary.serial
  ));
  const id=matches.length===1?matches[0][0]:'';
  if(id)claimed.add(id);
  return {serial,id,name,designation,employment:regular?'Regular':'Contractual'};
 });
}
