import {miscProformae} from './cbse-inspection-misc-proforma.js';

export function inspectionProformaKind(designation){
 const words=String(designation||'').toUpperCase().replace(/[^A-Z]+/g,' ').trim();
 if(/\b(LIBRARIAN|LIBRARY)\b/.test(words))return 'library';
 if(/\bART\b/.test(words))return 'art';
 if(/\bMUSIC\b/.test(words))return 'music';
 if(/\b(PHE|P HE|P H E|PHYSICAL EDUCATION|PHYSICAL AND HEALTH EDUCATION|TGT PET)\b/.test(words))return 'phe';
 if(/\b(W E|WE|WORK EXPERIENCE)\b/.test(words))return 'we';
 return 'classroom';
}

const text=(id,label,x,y,width,height=18)=>({id,label,x,y,width,height});
const checkRows=(prefix,x,rows)=>rows.map(([y,label],i)=>({id:prefix+i,label,x,y,width:15,height:15,check:true}));
export const classroomPages=[
 [
  text('teacher','Name of the Teacher',213,98,244),text('employee','Employee code',567,98,98),text('designation','Designation',751,98,60),
  text('date','Date of observation',384,122,189),text('period','Period',630,122,177),
  text('class','Class & Sec.',122,144,77),text('roll','Student On roll',306,144,94),text('present','Students. Present',524,144,106),text('absent','Students. Absent',756,144,51),
  text('subject','Subject',92,165,140),text('topic','Topic',272,165,141),text('subtopic','Sub Topic',482,165,118),text('competency','Competency',691,165,120),
  ...checkRows('i',48,[[224,'Provided overview and shared objectives of the lesson with students'],[257,'Reviewed relevant pre-requisites'],[278,'Used motivational elements'],[299,'Demonstrated an enthusiastic approach'],[319,'Other']]),
  ...checkRows('p',48,[[381,'Clearly written plan incorporating Learning Outcome(s)'],[418,'Well defined, measurable objectives/learning outcomes'],[451,'Objectives related to previous/future lessons'],[473,'Plan addressed modifications for individual needs'],[507,'Multiple intelligences addressed in the Plan'],[535,'Plan presented in a logical sequence'],[560,'Materials proposed to be used were relevant, appropriate and also available'],[594,'Other']]),
  text('planning','Yes/ No/ Up to some extent only',344,649,96,16),
  ...checkRows('q',48,[[711,'The teacher used questions requiring higher order thinking'],[750,'Gave sufficient ‘wait time’ before calling students to answer'],[780,'Communicated the expectations and rules for the class'],[807,'Engaged many/all students in learning'],[831,'Demonstrated personal regard for each student'],[852,'Students demonstrated respect for teacher and each other'],[881,'Meaningful feedback was provided to students'],[899,'Other']]),
  ...checkRows('ict',452,[[257,'Video clip'],[277,'Audio clip'],[298,'Images'],[319,'Web resources-live'],[338,'PPT'],[358,'White board (Physical)'],[382,'White board digital'],[418,'Screen sharing & live demo from PC'],[451,'Other']]),
  ...checkRows('s',452,[[534,'Involved many/all students'],[560,'Assigned exercises/problems for practice'],[594,'Provided appropriate feedback'],[616,'Reviewed essential concepts/ideas during the lesson'],[650,'Addressed needs of individual students'],[670,'Other']]),
  text('findings','Findings',506,785,319,59),text('innovations','Observations on the innovations planned/experiments undertaken by the teacher & its implementation in the classroomteaching',566,887,259,31),
  ...checkRows('c',53,[[966,'Teacher communicates clearly in English'],[988,'Teacher communicates clearly in Hindi'],[1008,'Teacher communicates clearly both in English and Hindi']]),
  ...checkRows('n',53,[[1075,'Maintained properly'],[1096,'Maintained, but not proper'],[1116,'No record/notebook maintained'],[1137,'Not checked']]),
  ...checkRows('b',446,[[966,'Better use of IT tools and resources'],[988,'Correction work'],[1008,'Communication.'],[1040,'Methodology'],[1075,'Lesson planning'],[1096,'Assessment techniques'],[1116,'Questioning'],[1137,'Other']])
 ],[
  ...checkRows('o',52,[[85,'Used variety of approaches and strategies'],[105,'Demonstrated knowledge of subject matter'],[126,'Kept focus on key objectives'],[147,'Provided summary/closure'],[168,'Adopted experiential learning strategies'],[188,'Adopted experiential learning strategies'],[209,'Actions were consistent with her/his STP'],[230,'Other']]),
  ...checkRows('m',52,[[272,'Procedures/routines well established'],[294,'Teacher kept students focused and on task'],[318,'Minimal time was used for transitions, discipline, organization'],[355,'Teacher exhibited high expectations for all students'],[379,'Teacher used effective time management'],[401,'Maintained a positive learning environment'],[422,'Used instructional time effectively'],[442,'Reinforced classroom behaviour expectations'],[464,'Constantly monitored classroom while teaching'],[485,'Other']]),
  ...checkRows('a',52,[[526,'Monitored and re-taught as and when necessary'],[550,'Students had opportunity to self and/or peer assess'],[582,'Criteria for assessment was clear to students'],[623,'Used results of previous assessment to drive lesson'],[654,'Other']]),
  ...checkRows('w',52,[[737,'Write lesson plan clearly with adequate forethought'],[758,'Make well defined, measurable objectives'],[778,'Relate objectives to previous/future lessons'],[799,'Plans should be presented in logical sequence'],[819,'Make appropriate and relevant material available'],[840,'Other']]),
  ...checkRows('t',52,[[881,'Demonstrate enthusiastic approach'],[901,'Use motivational introduction'],[922,'Provide overview and share objectives with students'],[953,'Use variety of approaches and strategies'],[974,'Incorporate wait time when questioning'],[994,'Keep focus on key objectives'],[1014,'Communicate clearly'],[1036,'Involve many/all students'],[1057,'Provide ample opportunities for practice'],[1078,'Provide summary/closure'],[1098,'Other']]),
  ...checkRows('r',446,[[85,'Establish procedures/routines well'],[105,'Keep students focused and on task'],[126,'Use minimal time for transitions, discipline, organization'],[147,'Positively reinforce appropriate student behaviour'],[168,'Use effective time management'],[188,'Maintain a positive learning environment'],[209,'Engage all students in learning'],[230,'Constantly monitor classroom while teaching'],[251,'Other']]),
  ...checkRows('e',446,[[295,'Monitor and re-teach as and when required'],[320,'Give opportunity to self and/or peer assess'],[356,'Use results of pre-assessment to develop lesson'],[378,'Keep up-to-date records of student progress'],[400,'Other']]),
  ...checkRows('g',446,[[462,'Outstanding'],[483,'Very Good'],[504,'Good'],[527,'Average'],[548,'Below average']]),
  ...checkRows('d',446,[[622,'Yes'],[655,'No']]),
  ...checkRows('v',446,[[736,'Fully satisfied'],[756,'Satisfied'],[777,'Not up to the expectation'],[797,'No improvement at all']]),
  text('date2','Date of Observation',450,857,150,19),text('suggestion','Suggestion (if any)',452,900,382,208)
 ]
];

export function inspectionFormFields(kind){
 if(kind==='classroom')return Object.fromEntries(classroomPages.flat().map(field=>[field.id,field.check?'check':'text']));
 return Object.fromEntries((miscProformae[kind]||[]).flatMap(block=>(block.table||[]).flatMap(row=>row.flatMap(cell=>cell.field?[[cell.field,'text']]:[]))));
}

export function inspectionTeacherFields(kind){
 if(kind==='classroom')return {
  employee:'Employee code',class:'Class and section',roll:'Students on roll',
  present:'Students present',absent:'Students absent',subject:'Subject',topic:'Topic',
  subtopic:'Subtopic',competency:'Competency'
 };
 if(kind==='library')return {
  m1_1_2:'Date of joining present KV',m1_2_2:'Date since posted in present KV',
  m1_3_2:'Classes, sections and periods per week',m1_4_2:'Other responsibilities'
 };
 return {m0_1_1:'Date of joining KVS',m0_2_0:'Class observed and period'};
}
