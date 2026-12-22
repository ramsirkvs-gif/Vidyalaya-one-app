export const WINTER_XII_TEACHERS=[
 'Mr. Aman Mandal','Mr. Michi Loder','Mr. Partha Protim Borah','Mr. Ramesh Yadav','Mr. S. K. Verma',
 'Mr. Sunil Kumar','Ms. Techi Yazar','Mr. Lenjing Gete','Mr. Nagendra Rai'
];
const [aman,michi,partha,,verma,sunil,techi,lenjing,nagendra]=WINTER_XII_TEACHERS;

export const WINTER_XII_HISTORY_INVIGILATORS={
 odd:'Mr. Gaurav Singh',
 even:'Mr. Ajaya Pratap Singh'
};
const alternateTest='another available test in a relevant subject';
const aiMcqActivity='AI MCQ test or '+alternateTest;

// A group without a subject code contains the students still free in that period.
export const WINTER_XII_TIMETABLE=[
 [
  ['Physics · Guided writing practice','AB',53,michi,'XII-B','042'],
  ['AI · Commerce','C',26,aman,'Computer Lab','843'],
  ['History writing practice / MCQ test','DE',62,WINTER_XII_HISTORY_INVIGILATORS,'XII-E','027']
 ],[
  ['Mathematics · Session 1','AC',28,verma,'XII-A','041'],
  ['AI · Humanities','DE',62,aman,'Computer Lab','843'],
  [aiMcqActivity,'AB',31,michi,'XII-B'],
  [aiMcqActivity,'C',20,sunil,'XII-C']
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
  [aiMcqActivity,'AB',17,michi,'XII-B'],
  [aiMcqActivity,'C',10,sunil,'XII-C'],
  ['History writing / slip test','D',14,lenjing,'XII-D'],
  ['AI writing / slip test, AI MCQ test, or '+alternateTest,'E',27,nagendra,'XII-E','843']
 ]
];
export const WINTER_XII_PERIODS=['8:00–9:00 a.m.','9:00–10:00 a.m.','10:00–11:00 a.m.','11:30 a.m.–12:30 p.m.','12:30–1:30 p.m.','1:30–2:30 p.m.'];
