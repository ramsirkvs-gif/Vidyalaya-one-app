import {schoolBoardDateSheet} from './cbse-board-datesheet-model.js';
import {studentIndex} from './cbse-mission-model.js';

export const WINTER_XII_TEACHERS=[
 'Mr. Aman Mandal','Mr. Michi Loder','Mr. Partha Protim Borah','Mr. Ramesh Yadav','Mr. S. K. Verma',
 'Mr. Sunil Kumar','Ms. Techi Yazar','Mr. Lenjing Gete','Mr. Nagendra Rai'
];
const [aman,michi,partha,ramesh,verma,sunil,techi,lenjing,nagendra]=WINTER_XII_TEACHERS;

// A group without a subject code contains the students still free in that period.
export const WINTER_XII_TIMETABLE=[
 [
  ['Physics · Guided writing practice','AB',53,michi,'XII-B','042'],
  ['AI · Commerce','C',26,aman,'Computer Lab','843'],
  ['History · Guided writing practice','DE',62,ramesh,'XII-E','027']
 ],[
  ['Mathematics · Session 1','AC',28,verma,'XII-A','041'],
  ['AI · Humanities','DE',62,aman,'Computer Lab','843'],
  ['AI MCQ test','AB',31,michi,'XII-B'],
  ['AI MCQ test','C',20,sunil,'XII-C']
 ],[
  ['AI · Science','AB',53,aman,'Computer Lab','843'],
  ['Economics','CD',37,techi,'XII-C','030'],
  ['Political Science','DE',51,lenjing,'XII-D','028']
 ],[
  ['Chemistry','AB',53,nagendra,'XII-A','043'],
  ['Accountancy','C',26,sunil,'XII-C','055'],
  ['History MCQ · Economics group','D',11,techi,'XII-D','030'],
  ['Political Science writing / slip test','D',24,verma,'XII-B','028'],
  ['History writing / slip test','E',27,partha,'XII-E','027']
 ],[
  ['Computer Science','A',12,partha,'Computer Lab','083'],
  ['Business Studies','C',26,sunil,'XII-C','054'],
  ['Chemistry writing / slip test','AB',41,nagendra,'XII-B'],
  ['History MCQ test','D',35,michi,'XII-D','027'],
  ['Political Science MCQ test','E',27,lenjing,'XII-E','028']
 ],[
  ['Mathematics · Session 2','AC',28,verma,'XII-A','041'],
  ['Informatics Practices','BCD',45,partha,'Computer Lab','065'],
  ['AI MCQ test','AB',17,michi,'XII-B'],
  ['AI MCQ test','C',10,sunil,'XII-C'],
  ['History writing / slip test','D',14,lenjing,'XII-D'],
  ['AI writing / slip test','E',27,nagendra,'XII-E','843']
 ]
];
export const WINTER_XII_PERIODS=['8:00–9:00 a.m.','9:00–10:00 a.m.','10:00–11:00 a.m.','11:30 a.m.–12:30 p.m.','12:30–1:30 p.m.','1:30–2:30 p.m.'];

export function winterXIIStudentTimetables(draft){
 const students=Object.values(studentIndex(draft)).filter(person=>person.classId==='XII'&&/^[A-E]$/i.test(person.section?.trim()));
 const papers=schoolBoardDateSheet(draft,'XII').rows;
 const schedule=new Map(students.map(student=>[student.key,[]]));
 const issues=new Set();
 for(const [period,lessons] of WINTER_XII_TIMETABLE.entries()){
  const assigned=new Set();
  for(const [activity,sections,expected,teacher,venue,code] of lessons){
   const roster=code?new Set(papers.filter(paper=>paper.codes.includes(code)).flatMap(paper=>paper.studentKeys)):null;
   const matched=students.filter(person=>sections.includes(person.section.trim().toUpperCase())&&
    (roster?roster.has(person.key):!assigned.has(person.key)));
   if(matched.length!==expected)issues.add(period);
   for(const student of matched){
    if(assigned.has(student.key))issues.add(period);
    assigned.add(student.key);
    schedule.get(student.key).push({period,activity,teacher,venue});
   }
  }
  if(assigned.size!==students.length)issues.add(period);
 }
 return {students,schedule,issues};
}
