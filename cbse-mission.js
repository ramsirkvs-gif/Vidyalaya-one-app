import {transferLabel,transferDateValid} from './cbse-student-transfer.js';
import {renderStudyMaterial} from './cbse-study-material-view.js';
import {attendanceRemarksBox} from './cbse-attendance-remarks.js';
import {pb1Under15Rows,renderPB1Under15} from './cbse-pb1-under-15.js';
import {pb1Report} from './cbse-pb1-analyser-model.js';
import {renderCompletedRemedial} from './cbse-remedial-public-view.js';
import {createReadCoalescer} from './cbse-read-coalescer.js';
import {renderContributionCredits,renderCreditBadge} from './cbse-contribution-credit-view.js';
import {createPrincipalNotificationPanel} from './cbse-principal-notifications-view.js';
import {renderMissionHolidays} from './cbse-mission-holidays-view.js';
import {renderWinterTimetable} from './cbse-winter-timetable-view.js';
import {renderTeamXTimetable} from './cbse-team-x-timetable-view.js';
import {renderBoardDateSheet} from './cbse-board-datesheet-view.js';
import {renderUpcomingRemedialClasses} from './cbse-remedial-upcoming-view.js';
import {renderRemedialProfileAttendance} from './cbse-remedial-participation-view.js';
import {renderRemedialPlanner} from './cbse-remedial-view.js';
import {matches} from './cbse-search.js';
import {missionTeamCounts} from './cbse-mission-summary.js';
import {clearMCQSelectionDrafts} from './cbse-mcq-selection-draft.js';
import {renderTeamNewsPage,renderTeamNewsStrip} from './cbse-team-news-view.js';
import {renderMCQProfileBadge,renderTeacherMCQParticipation} from './cbse-mcq-participation-view.js';
import {calendarVCRepairScript} from './cbse-vc-repair.js';
import {subjectStudentGroups,classXMathGroups,classXMathSectionSummary} from './cbse-subject-students.js';
import {renderMCQPage} from './cbse-mcq-view.js';
import {recordContactChanges} from './cbse-contact-audit.js';
import {renderFacultyEditor} from './cbse-faculty-editor-view.js';
import {conversationThreads,validateConversationContext} from './cbse-conversation-model.js';
import {renderConversationArea,renderConversationDashboard} from './cbse-conversation-view.js';
import {teacherConversation} from './cbse-teacher-conversation.js';
import {renderStaffContact,importStaffContacts} from './cbse-staff-contact.js';
import {importStudentPhotos,placeStudentPhoto,markStudentPhoto,observeStudentPhotos} from './cbse-student-photo.js';
import {showFacultyPortrait} from './cbse-faculty-portrait.js';
import {importVCSetup,importClassMeetings,calendarVCPlan,supportDuties,parseVCSetupCSV,supportRoleLabel,supportClasses,supportTeam} from './cbse-vc-model.js';
import {renderSupportTeam,renderSupportResponsibilities} from './cbse-vc-view.js';
import {calendarVCScript} from './cbse-vc-calendar.js';
import {renderAttendanceDetails} from './cbse-attendance-view.js';
import {importAttendanceRegisters} from './cbse-attendance-model.js';
import {readAttendancePDF} from './cbse-attendance-pdf.js';
import {sectionStream} from './cbse-stream-model.js';
import {renderStreamTiles} from './cbse-stream-view.js';
import {attendanceLines} from './cbse-attendance-display.js';
import {resolvedViewingData,teacherIdentityIds} from './cbse-view-data.js';
import {renderTeacherDiscussion} from './cbse-teacher-discussion.js';
import {unpackViewingMarks} from './cbse-view-codec.js';
import {renderProgressDiscussion,openPINContact} from './cbse-progress-panel.js';
import {requestTargets,requestProgress} from './cbse-report-requests.js';
import {percentage,markPercentage,outOf,renderPerformanceCriteria,renderCountStatistics,renderGenderStatistics,subjectCareLines} from './cbse-performance-display.js';
import {sectionTeam,sectionTeamText,renderSectionTeam,renderSectionTeams} from './cbse-section-team.js';
import {contactNumbers,meetingLink,mapLink,validateContact,serializePhones} from './cbse-contact-model.js';
import {renderContactActions,profileDetail} from './cbse-contact-view.js';
import {renderTeacherMeeting,teacherResponsibilities} from './cbse-teacher-review.js';
import {readSamagamExcel,parseSamagamGrid} from './cbse-samagam.js';
import {importAcademicHistory,recordedProgressRange} from './cbse-academic-model.js';
import {renderStudentAcademics,renderAcademicDashboard,monthLabel} from './cbse-academic-view.js';
import {readStaffResponse,saveFacultyWithRefresh} from './cbse-service-response.js';
import {parsePINCSV,pinTemplateCSV,validatePINRows} from './cbse-pin-import.js';
import {importBasicStudents,parseCSVRows} from './cbse-basic-import.js';
import {entries,clone,emptyDraft} from './cbse-model.js';
import {emptyFaculty} from './cbse-faculty-model.js';
import {emptyMission,validateMission,studentIndex,staffIndex,studentProgress,genderCounts,RECORD_KINDS,today} from './cbse-mission-model.js';
import {MONITOR_AREAS,DETAIL_FIELDS,monitoringDetailLines} from './cbse-monitoring-model.js';
import {el,cell,head,options,stats,date} from './cbse-ui.js';
const $=id=>document.getElementById(id);
// Refresh always returns to the master Overview. Direct links still work on entry.
const routeTrail=[location.hash],teacherViews=new Map(),academicViews=new Map();let backing=false;
let principalLoginPending=false,principalLoginScroll=null,principalNotificationPanel=null;
let authEvent=0;
let remedialBoardRefresh=null;
let lastSharedViewCheck=0;
let viewer=false,viewLoading=false,viewReloadPending=false,viewError='',curtainRequired=false,pinDirectory=[],viewVersions='',renderedRoute='';
let draft=null,faculty=null,mission=null,published=null,principal=false,user=null,auth,authApi,api,db,stops=[],generation=0,busy=false,editorSave=null,editorRevision=0,publicState='loading',searchTimer;
const message=(text,type='')=>{$('mission-message').textContent=text;$('mission-message').className=`mission-state ${type}`;$('mission-message').dataset.state=type==='error'?'error':(published||viewPrivate())?'ready':publicState;};
const route=()=>new URLSearchParams(location.hash.slice(1));
const editable=()=>principal&&draft&&faculty&&mission;
const canBrowse=()=>!!draft&&!!faculty&&!!mission&&(principal||viewer);
const go=values=>{location.hash=new URLSearchParams(values).toString();};
async function signInPrincipalHere(password){
 if(!authApi?.signInWithEmailAndPassword||!auth||!api)throw Error('Sign-in is still connecting. Please try again.');principalLoginPending=true;principalLoginScroll=scrollY;
 try{const result=await authApi.signInWithEmailAndPassword(auth,'ramsirkvs@gmail.com',password);const role=await api.get(api.ref(db,'cbse/adminUid'));const uid=result?.user?.uid||auth.currentUser?.uid;if(!uid||role.val()!==uid)throw Error('This account does not have Principal access.');}
 catch(error){principalLoginPending=false;principalLoginScroll=null;const code=String(error.code||'');if(/invalid-credential|wrong-password|user-not-found/.test(code))throw Error('Principal password is incorrect.');if(code.includes('too-many-requests'))throw Error('Too many sign-in attempts. Try again later.');if(code.includes('network'))throw Error('Cannot reach Firebase. Check your connection and try again.');throw error;}
}
function openTeacherProfile(id){
 const current=route().get('staff'),close=document.querySelector('.teacher-inline-review:not([hidden]) [data-close-review]');if(close&&current&&teacherIdentityIds(current,faculty,mission).includes(id)){close.click();return;}go({staff:id});
}
function navigateBack(){
 const close=document.querySelector('.teacher-inline-review:not([hidden]) [data-close-review]');if(close){close.click();return;}
 if(routeTrail.length>1){routeTrail.pop();backing=true;history.back();return;}
 const r=route();if(r.get('student')&&r.get('reviewStaff'))go({staff:r.get('reviewStaff')});else if(r.get('student')){const p=people()[r.get('student')];go(p?{zone:'students',class:p.classId,section:p.sectionId}:{zone:'students'});}else if(r.get('staff'))go({zone:'teachers',tab:'teachers',class:r.get('staff').split(':')[0]});else if(r.get('section'))go({zone:'students',class:r.get('class')});else if(r.get('class'))go({zone:r.get('zone')||'students'});else go({});
}
const uid=prefix=>`${prefix}_${crypto.randomUUID().replaceAll('-','')}`;
const button=(label,fn,primary=false)=>{const b=el('button',label,primary?'primary':'');b.type='button';b.onclick=fn;return b;};
const badge=value=>el('span',value==='grey'?'Not assessed':value==='critical'?'CRITICAL FAIL':value==='red'?'FAIL (EXCLUDING CRITICAL)':value==='green'?'SECURE PASS':value==='yellow'?'BORDERLINE':value==='pass'?'PASS ABOVE BORDERLINE':value.toUpperCase(),`band ${value}`);
function panel(title,parent=$('mission-view')){const p=el('section',undefined,'panel');if(title)p.append(el('h2',title));parent.append(p);return p;}
function table(parent,labels){const box=el('div',undefined,'table-scroll'),t=el('table'),h=el('thead'),b=el('tbody');head(h,labels);t.append(h,b);box.append(t);parent.append(box);return b;}
function publicStudents(){const out={};for(const[publishedKey,s]of entries(published?.sections))for(const[id,p]of entries(s.students)){const sectionId=publishedKey.startsWith(s.classId+'_')?publishedKey.slice(s.classId.length+1):s.section;const key=`${s.classId}:${sectionId}:${id}`;out[key]={...p,key,classId:s.classId,section:s.section,sectionId,stream:s.stream};}return out;}
const viewPrivate=()=>principal&&draft||viewer&&draft;
const people=()=>viewPrivate()?studentIndex(draft):publicStudents();
const staff=()=>staffIndex(faculty,mission);
function staffStandards(id){const identities=teacherIdentityIds(id,faculty,mission),duties=teacherResponsibilities(id,faculty,mission);return ['X','XII'].filter(cl=>identities.some(key=>key.startsWith(cl+':'))||[...duties.ct,...duties.subjects].some(a=>a.classId===cl)||supportDuties(mission,id,cl).length);}
function staffName(id){return staff()[id]?.name||'Not assigned / removed staff';}
function listPeople(cl,section){return entries(people()).filter(([,p])=>(!cl||p.classId===cl)&&(!section||p.sectionId===section));}
function classSections(cl){if(viewPrivate())return entries(draft.classes?.[cl]?.sections);return entries(published?.sections).filter(([,s])=>s.classId===cl).map(([key,s])=>[key.startsWith(cl+'_')?key.slice(cl.length+1):s.section,{name:s.section,stream:s.stream}]);}
function render(force=false){const sameRoute=renderedRoute===location.hash,view=document.getElementById('mission-view');if(force!==true&&sameRoute&&view){const focused=view.contains(document.activeElement)&&document.activeElement?.matches?.('input,select,textarea,[contenteditable=true]'),filtered=[...view.querySelectorAll('input[type=search],input[type=date]')].some(input=>input.value);if(view.querySelector('[data-remedial-workspace]')){remedialBoardRefresh?.();return;}if(view.querySelector('[data-mcq-workspace],[data-news-workspace],[data-exam-centre-workspace], [data-credit-workspace], [data-study-material-workspace]')||focused||filtered)return;}const top=scrollY,left=scrollX,hash=location.hash;renderMissionContent(force);if(sameRoute&&force!==true)requestAnimationFrame(()=>{if(location.hash===hash)window.scrollTo({top,left,behavior:'instant'});});}
function renderMissionContent(force=false){
 if(force!==true&&renderedRoute===location.hash&&((!busy&&document.querySelector('#mission-view form[data-portal-dirty="true"]'))||(busy&&document.querySelector('#mission-view .faculty-unified-form, #mission-view [data-mcq-workspace], #mission-view [data-news-workspace], #mission-view [data-exam-centre-workspace], [data-credit-workspace], [data-study-material-workspace]'))))return;const previousStaff=new URLSearchParams(renderedRoute.slice(1)).get('staff');if(previousStaff&&previousStaff!==route().get('staff')&&teacherViews.has(previousStaff))teacherViews.get(previousStaff).review=null;renderedRoute=location.hash;
 if(draft&&faculty&&mission){const resolved=resolvedViewingData(draft,faculty,mission);faculty=resolved.faculty;mission=resolved.mission;}
 const active=canBrowse(),r=route();if(!active)for(const dialog of document.querySelectorAll('dialog[data-mcq-answer-key],dialog[data-credit-review]'))dialog.close();document.body.classList.toggle('mission-detail-view',r.size>0);document.body.classList.toggle('mission-home-view',!r.size);document.body.classList.toggle('mission-teacher-profile',r.has('staff'));document.body.classList.toggle('mission-mcq-view',r.get('tab')==='mcq');document.title=r.get('tab')==='board-dates'&&r.get('exam')==='preboard2'?(r.get('gate')==='0'?'PB-2 Date Sheet':'PB-2 On-Gate Student Attendance'):r.get('tab')==='mcq'?'MCQ महाअभियान | Vidyalaya One':'Mission Perfect 100 | CBSE X & XII';$('mission-tools').hidden=!editable();$('mission-signout').hidden=!principal;$('mission-manage').hidden=!editable();$('mission-principal-entry').hidden=!!editable();$('mission-view-exit').hidden=!viewer||!!principal;$('mission-principal-entry').textContent=user?'My workspace':'Principal';$('mission-principal-entry').setAttribute('aria-label',user?'Principal workspace':'Principal login');
 document.body.classList.toggle('mission-pb2-gate',r.get('tab')==='board-dates'&&r.get('exam')==='preboard2'&&r.get('gate')!=='0');
 const nav=$('mission-nav');nav.replaceChildren();
 if(!r.size){
  const segments=[
   ['🪙 Team Contribution Credit',{tab:'credits'}],
   ['MCQ महाअभियान',{tab:'mcq'}],['Direct Scan',{tab:'mcq',mcq:'scan'}],['Offline MCQ Marks Entry',{tab:'mcq',mcq:'offline'}],
   ['Remedial Class Manager',{tab:'remedial'}],['Completed Remedial Classes',{tab:'completed-remedial'}],['Winter Break TT & Attendance (Upload NOC from Parents)',{tab:'winter-timetable'}],
   ['PB-2 Date Sheet & On-Gate Attendance',{tab:'board-dates',exam:'preboard2'}],['CBSE Date Sheet 2027 & Student Attendance',{tab:'board-dates',exam:'cbse'}],
   ['Study Material Distribution · Signature PDF',{tab:'study-material'}]
  ];
  for(const[label,values]of segments){const item=button(label,()=>go(values));if(values.tab==='credits'){item.replaceChildren(el('span','🪙','mission-credit-coin'),el('strong','Team Contribution Credit · Merit List'));item.querySelector('.mission-credit-coin').setAttribute('aria-hidden','true');item.setAttribute('aria-label','🪙 Team Contribution Credit');}item.dataset.masterSegment=values.mcq==='scan'?'direct-scan':values.mcq==='offline'?'offline-mcq':values.tab||values.zone||'overview';if(!Object.keys(values).length)item.setAttribute('aria-current','page');nav.append(item);}
 }else{
  nav.append(button('← Back',navigateBack),button('⌂ Home',()=>go({})));
 }
 nav.classList.toggle('mission-compact-nav',r.size>0);
 const summary=$('mission-summary');
 if(r.size)summary.replaceChildren();else renderSummary();
 $('mission-search-input').placeholder=active?'Find a student, faculty or phone number…':'Find a student, roll number or section…';
 if(document.activeElement!==$('mission-search-input'))$('mission-search-input').value=r.get('q')||'';
 for(const[id,selected]of [['mobile-mission-home',!r.size],['mobile-mission-x',r.get('class')==='X'&&!r.has('q')],['mobile-mission-xii',r.get('class')==='XII'&&!r.has('q')],['mobile-mission-search',r.has('q')]]){if(selected)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');}
 const reviewState=teacherViews.get(r.get('staff'));if(reviewState?.review&&document.querySelector('.teacher-inline-review:not([hidden])'))reviewState.reviewY=scrollY;if(reviewState&&!reviewState.review)reviewState.listScroll=Object.fromEntries([...document.querySelectorAll('.teacher-student-scroll')].map(n=>[n.dataset.sectionKey,n.scrollTop]));document.body.classList.remove('teacher-student-review-open');
 const view=$('mission-view');view.setAttribute('aria-busy','false');view.replaceChildren();const cl=r.get('class'),section=r.get('section'),student=r.get('student'),staffId=r.get('staff'),tab=r.get('tab');
 if(tab==='student-tc'&&editable()){renderTransferRecords(view,r);return;}
 if(tab==='completed-remedial'){
  showCompletedRemedial(view);return;
 }
 if(!active&&r.size){
  const completed=el('a','Completed remedial classes','button');
  completed.href='#tab=completed-remedial';view.append(completed);
 }
 if(principalLoginPending&&!active&&tab!=='mcq'){panel('Signing in to your Principal workspace…');return;}
 if(!active&&!principal&&curtainRequired){renderCurtain();return;}
 if(!active){renderRosterConnection(view,tab,r.get('q'));return;}
 if(r.has('q')){renderSearch(r);return;}
 if(student){renderStudent(student);if(r.get('fromSubject'))$('mission-view').prepend(button(r.get('fromSubjectClass')==='X'?'Back to X Maths students':'Back to XII students by subject',()=>go({tab:'subject-students',...(r.get('fromSubjectClass')==='X'?{class:'X'}:{}),subject:r.get('fromSubject'),...(r.get('fromSubjectClass')==='X'&&r.get('fromMathSection')?{mathSection:r.get('fromMathSection')}:{})})));return;}if(staffId&&active){renderStaff(staffId);return;}
 if(tab&&active){if(!editable()&&!['teachers','academics','conversations','mcq','news','study-material','subject-students','remedial','timetable','board-dates','team-x-timetable','winter-timetable','holidays','credits'].includes(tab)){renderTeacherDirectory();return;}renderArea(tab);return;}
 if(tab&&(MONITOR_AREAS[tab]||tab==='timetable')){const area=MONITOR_AREAS[tab]||{title:'Break / remedial timetable',description:'Teacher, class, time, room and purpose for planned support sessions.'},p=panel(area.title);p.append(el('p',area.description),el('p',user?'Your Principal session is active. Complete Mission activation to open private monitoring records.':'Principal access opens feeding and reviews. Staff PIN access opens authorised student support information.','muted'));p.append(Object.assign(el('a','Open Principal workspace','button'),{href:'cbse-admin.html'}),Object.assign(el('a','Faculty PIN access','button'),{href:'cbse-staff.html'}));if(tab==='teachers')renderMonitoringTiles();return;}
 if(!cl){
  const zone=r.get('zone');
  if(zone){const heading=el('div',undefined,'mission-heading');heading.append(el('h2',zone==='teachers'?'Teacher-wise overview':'Student-wise overview'));view.append(heading);}
  const zones=el('div',undefined,'zone-grid master-zones');
  if(!zone){for(const[label,value]of [['Teacher-wise overview','teachers'],['Student-wise overview','students']]){const tile=button('',()=>go({zone:value}));tile.className='overview-choice';tile.append(el('strong',label));zones.append(tile);}}
  else for(const c of ['X','XII']){const total=viewPrivate()?listPeople(c).length:entries(published?.sections).filter(([,s])=>s.classId===c).reduce((n,[,s])=>n+(Number(s.count)||0),0);zones.append(zoneCard(c,classSections(c).length,total,()=>go({zone,...(zone==='teachers'?{tab:'teachers'}:{}),class:c})));}
  for(const tile of zones.children)if(zone){const c=tile.classList.contains('class-xii')?'XII':'X';tile.append(el('small','Sections: '+classSections(c).map(([,s])=>s.name).join(', '),'zone-sections'));}view.append(zones);return;
 }
 const examId='',selectedSection=section&&classSections(cl).find(([id])=>id===section)?.[1],effectiveStream=cl==='XII'&&selectedSection?sectionStream(cl,selectedSection.name):cl==='XII'?sectionStream('XII','',r.get('stream')||''):r.get('stream')||'',gender=['girl','boy','unknown'].includes(r.get('gender'))?r.get('gender'):'',records=listPeople(cl,section).filter(([,p])=>!effectiveStream||p.stream===effectiveStream),total=records.length,genders=active?genderCounts(records.map(([key])=>key),mission):{girl:0,boy:0,unknown:total},cohort=records.filter(([key])=>!gender||(mission.students?.[key]?.gender||'unknown')===gender);
 const classContext=active?el('section',undefined,'panel class-context-panel'):null;
 const top=panel(section?`Class ${cl} · Section ${classSections(cl).find(([id])=>id===section)?.[1]?.name||section}`:`Class ${cl} zone`),context={zone:'students',class:cl,...(section?{section}:{}),...(effectiveStream?{stream:effectiveStream}:{})};
 if(cl==='XII'&&active){if(section)top.append(el('p',`${effectiveStream} · Section ${selectedSection?.name||section}`,'stream-fixed'));else renderStreamTiles(top,Object.fromEntries(listPeople('XII')),{selected:effectiveStream,onSelect:stream=>go({zone:'students',class:'XII',...(stream?{stream}:{})})});}

 if(!section&&(cl!=='XII'||effectiveStream)){const zones=el('div',undefined,'zone-grid section-zones');for(const[id,s]of classSections(cl)){if(effectiveStream&&sectionStream(cl,s.name,draft.streams?.[s.stream]?.name||s.stream||'')!==effectiveStream)continue;const tile=zoneCard(cl,1,listPeople(cl,id).length,()=>go({...context,section:id}),s.name);if(active)tile.append(el('small',sectionTeamText(sectionTeam(faculty,cl,id,s.name,mission)),'zone-team'));zones.append(tile);}top.append(zones);}
 if(active){
  const range=recordedProgressRange(mission,records.map(([key])=>key));top.append(el('p',range.to?`Latest monthly progress · ${monthLabel(range.from)} to ${monthLabel(range.to)} · approved PB-1 used for latest status where available`:'Monthly history · no monthly marks imported yet','latest-progress-note'),button('Open academic history',()=>go({tab:'academics',class:cl,...(section?{section:draft.classes[cl].sections[section].name}:{}),...(effectiveStream?{stream:effectiveStream}:{})})));

  renderPerformanceCriteria(classContext,records.flatMap(([key])=>studentProgress(key,mission,draft).subjects.map(s=>s.latest)).filter(Boolean),mission,{classId:cl});
  const contextColumns=el('div',undefined,'section-context-columns'),teams=el('div',undefined,'section-team-grid compact-teams'),seen=new Set();for(const[,person]of records)if(!seen.has(person.sectionId)){seen.add(person.sectionId);renderSectionTeam(teams,sectionTeam(faculty,cl,person.sectionId,person.section,mission),{onTeacher:openTeacherProfile});}contextColumns.append(teams);
  renderSubjectTeachers(cl,section,effectiveStream,contextColumns);classContext.prepend(el('h2','Class team & reference'),contextColumns);
  renderGenderStatistics(top,genders,total,{selected:gender,onSelect:value=>go({...context,...(value?{gender:value}:{})})});
  top.append(el('p',`${genders.unknown} students: gender not recorded${gender?' · Showing '+(gender==='girl'?'girls':gender==='boy'?'boys':'gender not recorded')+' · '+outOf(cohort.length,total):''}`,'muted'));
  const bands={critical:0,red:0,yellow:0,pass:0,green:0,grey:0};for(const[key]of cohort)bands[studentProgress(key,mission,draft,examId).academic]++;renderCountStatistics(top,bands,cohort.length,{selected:r.get('band')||'all',onSelect:band=>go({...context,...(gender?{gender}:{}),...(band!=='all'?{band}:{})})});
 }
 const p=panel('Students');p.id='class-student-list';const search=el('input');search.type='search';search.placeholder='Search all students by name, roll number or stream';search.setAttribute('aria-label','Search mission students');p.append(search);const count=el('p',undefined,'result-summary'),list=el('div',undefined,'student-cards');p.append(count,list);
 const draw=()=>{list.replaceChildren();const searching=!!search.value.trim(),candidates=searching?entries(people()):cohort,found=candidates.filter(([key,s])=>{const band=r.get('band');if(band&&!searching){const actual=studentProgress(key,mission,draft,examId).academic;if(band==='fail'?!['critical','red'].includes(actual):actual!==band)return false;}return matches(`${s.name} ${s.roll} Class ${s.classId} Section ${s.section} ${s.stream}`,search.value);});count.textContent=`${searching?'All classes · ':''}Showing ${outOf(found.length,candidates.length)}${gender&&!searching?' · '+(gender==='girl'?'Girls':gender==='boy'?'Boys':'Gender not recorded'):''} · Tap a card to open the profile`;for(const[key,s]of found)list.append(personCard(key,s,active,searching?'':examId));if(!found.length)list.append(el('p','No matching students.','mission-empty'));};search.oninput=draw;draw();if(classContext){$('mission-view').append(classContext);if(section){const discussions=panel();discussions.id='class-conversations';renderConversationArea(discussions,conversationContext({kind:'class',classId:cl,sectionId:section,subjectId:'',studentKeys:[]}),conversationUI());top.append(button('Class discussion / @tag a teacher',()=>discussions.scrollIntoView({block:'start',behavior:'smooth'})));}}
}

function renderSubjectStudents(){
 const classId=route().get('class')==='X'?'X':'XII',maths=classId==='X',p=panel(maths?'Class X · Maths Basic / Standard':'Class XII · Students by subject');if(!canBrowse()){p.append(el('p','Open staff view or sign in as Principal to view subject enrolments.'));return;}
 const sectionRows=maths?classXMathSectionSummary(draft):[],sectionId=sectionRows.some(row=>row.sectionId===route().get('mathSection'))?route().get('mathSection'):'',openMaths=(key,sid='')=>go({tab:'subject-students',class:'X',...(key?{subject:key}:{}),...(sid?{mathSection:sid}:{})});
 if(maths){const summary=el('section',undefined,'maths-section-summary');summary.dataset.mathsSectionSummary='true';summary.append(el('h3','Section-wise current Maths enrolment'),el('p','Current saved choices · Basic (241) · Standard (041)','muted'));const body=table(summary,['Section','Maths Basic · 241','Maths Standard · 041','Not set','Both · review','Total students']),totals={basic:0,standard:0,unassigned:0,both:0,total:0};for(const row of sectionRows){const tr=el('tr');tr.dataset.mathsSection=row.sectionId;if(sectionId===row.sectionId)tr.classList.add('maths-current-section');cell(tr,'X-'+row.section);for(const [field,key,label]of [['basic','code:241','Maths Basic'],['standard','code:041','Maths Standard']]){const count=button(String(row[field]),()=>openMaths(key,row.sectionId));count.setAttribute('aria-label','Class X-'+row.section+' '+label+': '+row[field]+' '+(row[field]===1?'student':'students'));cell(tr,'').append(count);}for(const field of ['unassigned','both','total'])cell(tr,String(row[field]));for(const key of Object.keys(totals))totals[key]+=row[key];body.append(tr);}const total=el('tr');total.className='maths-summary-total';cell(total,'All sections');for(const key of ['basic','standard','unassigned','both','total'])cell(total,String(totals[key]));body.append(total);summary.append(el('p','Not set includes unspecified Maths. Both-marked students appear in both option counts and need enrolment review. Saved edits update these counts and lists automatically.','muted'));p.append(summary);}
 const groups=(maths?classXMathGroups(draft):subjectStudentGroups(draft,'XII')),label=el('label',maths?'Select Maths option':'Select subject'),subject=el('select');subject.name=maths?'x-student-subject':'xii-student-subject';subject.setAttribute('aria-label',maths?'Select Maths option':'Select subject');const selected=groups.find(g=>g.key===route().get('subject'));options(subject,[['',maths?'Select Maths Basic or Standard':'Select a subject'],...groups.map(g=>[g.key,g.name+' · '+g.studentKeys.length+(g.studentKeys.length===1?' student':' students')])],selected?.key||'');label.append(subject);p.append(label);subject.onchange=()=>maths?openMaths(subject.value,sectionId):go({tab:'subject-students',...(subject.value?{subject:subject.value}:{})});
 if(maths){const sectionLabel=el('label','Section'),section=el('select');section.name='x-maths-section';section.setAttribute('aria-label','Maths section');options(section,[['','All Class X sections'],...sectionRows.map(row=>[row.sectionId,'X-'+row.section])],sectionId);sectionLabel.append(section);p.append(sectionLabel);section.onchange=()=>openMaths(subject.value,section.value);}
 if(!groups.length){p.append(el('p','No Class XII subjects are saved yet.','mission-empty'));return;}if(!selected){p.append(el('p',maths?'Choose Maths Basic / Standard, or click a section count to see its students.':'Choose a subject to see its students across all Class XII sections.'));return;}
 const roster=people(),cohort=selected.studentKeys.map(key=>[key,roster[key]]).filter(([,s])=>s&&(!maths||!sectionId||s.sectionId===sectionId)).sort((a,b)=>a[1].section.localeCompare(b[1].section,undefined,{numeric:true})||String(a[1].roll||'').localeCompare(String(b[1].roll||''),undefined,{numeric:true})||a[1].name.localeCompare(b[1].name));
 p.append(el('p',cohort.length+' students · '+selected.name+' · '+(maths&&sectionId?'Class X-'+sectionRows.find(s=>s.sectionId===sectionId).section:'All '+classId+' sections'),'result-summary'));const cards=el('div',undefined,'student-cards');cards.dataset.subjectStudentList='true';for(const[key,s]of cohort)cards.append(personCard(key,s,true,'',{fromSubject:selected.key,...(maths?{fromSubjectClass:'X',...(sectionId?{fromMathSection:sectionId}:{})}:{})}));if(!cohort.length)cards.append(el('p','No students are enrolled in this subject.','mission-empty'));p.append(cards);if(maths)p.append(el('p','Only saved Basic/Standard enrolments are shown. An unspecified Maths subject is not assigned to either option.','muted'));
}

function renderSubjectTeachers(cl,section,stream='',parent){
 const p=parent?el('section',undefined,'compact-subject-teachers'):panel('Section subject teachers');if(parent){p.append(el('h3','Section subject teachers'));parent.append(p);}const b=table(p,['Section','Subject','Subject teacher','Practice / AI support']);let count=0;
 for(const[sid,s]of classSections(cl)){if(section&&sid!==section||stream&&sectionStream(cl,s.name,draft.streams?.[s.stream]?.name||s.stream||'')!==stream)continue;for(const[subjectId,subject]of entries(s.subjects)){const row=el('tr'),assignment=Object.values(mission.allocations||{}).find(a=>a.classId===cl&&a.sectionId===sid&&a.subjectId===subjectId);cell(row,`${cl}-${s.name}`);cell(row,subject.name);const teacher=cell(row,'');if(assignment&&staff()[assignment.staffId])teacher.append(button(staffName(assignment.staffId),()=>go({staff:assignment.staffId})));else teacher.append(el('span','Not assigned / vacant','muted'));if(assignment?.temporary)teacher.append(el('small','Temporary coverage','temporary-teacher-note'));if(editable())teacher.append(button(assignment?'Change teacher':'Assign teacher',()=>editAllocation(cl,sid,subjectId)));const supportCell=cell(row,'');for(const member of supportTeam(mission,faculty,cl,sid,[subjectId]).filter(t=>['prt','support','other_support'].includes(t.supportRole))){const line=el('div',undefined,'subject-support-line');line.append(el('small',supportRoleLabel(member.supportRole)),button(member.name,()=>openTeacherProfile(member.id)));supportCell.append(line);}if(!supportCell.childElementCount)supportCell.textContent='—';b.append(row);count++;}}
 if(!count)p.append(el('p','No subjects recorded for this selection.','muted'));
}

let attendanceRemarksRequest;
function showAttendanceRemarks(parent,key){
 if(!canBrowse())return;
 const owner=principal?user:viewer;
 if(!attendanceRemarksRequest||attendanceRemarksRequest.owner!==owner||attendanceRemarksRequest.expires<=Date.now()){
  const result=principal?staffAPI('task-principal',{operation:'attendance6-remarks'}):
   sharedAPI('task-read',{operation:'attendance6-remarks'});
  const request={owner,expires:Date.now()+30000,result};
  attendanceRemarksRequest=request;
  result.catch(()=>{if(attendanceRemarksRequest===request)attendanceRemarksRequest=undefined;});
 }
 attendanceRemarksRequest.result.then(({remarks})=>{
  if(!parent.isConnected||!canBrowse()||(principal?user:viewer)!==owner)return;
  const box=attendanceRemarksBox(remarks?.[key]);
  if(box)parent.append(box);
 }).catch(()=>{});
}

function renderStudent(key,review={}){
 const container=review.parent||$('mission-view'),overview=el('div',undefined,'student-overview-grid');container.append(overview);const studentPanel=(title,parent=container)=>panel(title,parent);
 const s=people()[key];if(!s){studentPanel('Student not found').append(el('p','Return to the standard/section list.'));return;}
 const p=studentPanel(s.name,overview);p.classList.add('student-identity-card');p.append(el('p',`Class ${s.classId}-${s.section} · Roll ${s.roll} · ${s.stream?s.stream+' · ':''}Section total: ${listPeople(s.classId,s.sectionId).length} students`));
 if(!canBrowse()){p.append(el('p',viewPrivate()?'Your student roster is available. Complete the one-time Mission activation to open monitoring and feeding controls.':'This is the published student profile. Staff access opens authorised academic and monitoring information.'));p.append(Object.assign(el('a','Faculty PIN access','button'),{href:'cbse-staff.html?student='+encodeURIComponent(key)}));return;}
 const transfer=transferLabel(mission.studentTransfers?.[key]);
 if(transfer)p.append(el('p',transfer,'band red'));
 showAttendanceRemarks(p,key);
 if(mission.studentPhotos?.[key])placeStudentPhoto(p,s,mission.studentPhotos[key]);else if(viewer)sharedAPI('view-student-photo',{studentKey:key}).then(result=>{if(canBrowse()&&p.isConnected&&result.photo)placeStudentPhoto(p,s,result.photo);}).catch(()=>{});

 const reviewTeacher=review.teacherId||route().get('reviewStaff'),reviewSubjects=String(review.subjects??route().get('subject')??'').split(',').filter(id=>s.subjects?.[id]),reviewSubject=reviewSubjects[0],reviewPerson=reviewSubjects.length?{...s,subjects:Object.fromEntries(reviewSubjects.map(id=>[id,true]))}:s;if(reviewSubjects.length){p.append(el('p',`Subject-teacher review: ${reviewSubjects.map(id=>s.subjectCatalog[id]?.name||id).join(', ')} · Only these subjects and relevant teacher remarks are shown.`,'scope-notice'),button('Open full student profile',()=>review.parent?review.openFull?.():go({student:key})));if(reviewTeacher&&!review.parent)p.append(button('Back to teacher page',()=>go({staff:reviewTeacher})));}
 const progress=studentProgress(key,mission,draft,'',reviewSubjects),contact=mission.students?.[key]||{gender:'unknown',guardian:'',phones:'',location:''};
 p.append(badge(progress.academic));renderMCQProfileBadge(p,mission,key,{draft,staff:staff()});renderRemedialProfileAttendance(p,mission,key,reviewSubjects);renderUpcomingRemedialClasses(p,mission,{studentKey:key,subjectScope:reviewSubjects});for(const line of attendanceLines(key,mission,progress))p.append(el('p',line,'attendance-summary'));
 const controls=el('div',undefined,'actions');if(editable())controls.append(button('Edit basic details / address',()=>editContact(key)),button('Record Transfer Certificate',()=>go({tab:'student-tc',class:s.classId,section:s.section,rolls:String(s.roll),date:mission.studentTransfers?.[key]?.date||today()})),button('Record marks',()=>editMark(key)),button('Record attendance',()=>editAttendance(key)),button('Print meeting summary',()=>window.print()));else controls.append(button('Print meeting summary',()=>window.print()));if(editable())controls.append(button(contact.meetingLink?'Change meeting link':'Set meeting link',()=>editMeeting(key)));p.append(controls);renderAttendanceDetails(p,key,mission);
 const contacts=studentPanel('Important contacts · One-to-one VC',overview);contacts.classList.add('student-contact-card','important-contact-plate');contacts.id='student-contact-section';profileDetail(contacts,'Gender',({boy:'Boy',girl:'Girl',unknown:'Not recorded'})[contact.gender]||'Not recorded');profileDetail(contacts,'Parent / Guardian',contact.guardian);profileDetail(contacts,'Address',contact.location);if(contact.email)profileDetail(contacts,'Email',contact.email);
 const teamDetails=el('details',undefined,'student-mentor-details');teamDetails.append(el('summary','Prime mentors & support team'));renderSectionTeam(teamDetails,sectionTeam(faculty,s.classId,s.sectionId,s.section,mission,reviewSubjects.length?reviewSubjects:Object.keys(s.subjects||{})),{onTeacher:openTeacherProfile,heading:false});contacts.append(teamDetails);
 if(contact.updatedAt)contacts.append(el('small','Updated by '+(contact.updatedByName||(contact.updatedBy==='principal'?'Principal':'Contributor'))+' · '+date(contact.updatedAt),'contact-update-stamp'));
 renderContactActions(contacts,contact,{student:s,principal:!!editable(),onEdit:scope=>openPINContact({person:s,contact,staff:staff(),pinStaff:pinDirectory,scope,principal:!!editable(),onSubmit:editable()?savePrincipalContact:submitPINUpdate})});
 const academic=studentPanel();academic.id='student-academic-section';renderStudentAcademics(academic,reviewPerson,mission,{showCriteria:!review.parent,staff:staff(),supportFor:(person,subject)=>supportTeam(mission,faculty,person.classId,person.sectionId,[subject]),onTeacher:openTeacherProfile,onAssignTeacher:editable()?editAllocation:undefined,onEditMark:editable()?editMark:undefined});


 const attendance=entries(mission.attendance).filter(([,a])=>a.studentKey===key);if(attendance.length){const a=el('details',undefined,'panel student-attendance-history');a.append(el('summary','Attendance history'));container.append(a);const ab=table(a,['Date','Session','Status','Action']);for(const[id,r]of attendance.sort((a,b)=>b[1].date.localeCompare(a[1].date))){const row=el('tr');cell(row,r.date);cell(row,r.session);cell(row,r.status);if(editable())cell(row,'').append(button('Edit',()=>editAttendance(key,id)));ab.append(row);}}
 renderStudentDiscussion(key,{...review,teacherId:reviewTeacher,subjects:reviewSubjects.join(',')});const quick=el('nav',undefined,'profile-quick-nav');quick.setAttribute('aria-label','Student profile sections');for(const[label,target]of [['Academics','student-academic-section'],['Call / map','student-contact-section'],['Remarks','student-conversations-section']])quick.append(button(label,()=>document.getElementById(target)?.scrollIntoView({behavior:'smooth',block:'start'})));overview.after(quick);

}
function renderStaff(id){
 const t=staff()[id];if(!t){panel('Staff profile unavailable');return;}
 const header=panel();header.id='teacher-profile-overview';header.classList.add('teacher-profile-header');const p=el('div',undefined,'teacher-profile-identity');header.append(p);p.append(el('h2',t.name),el('p',`${t.designation||supportRoleLabel(t.kind)} · ${t.subjects||'Support team'}`),el('small','Classes '+(staffStandards(id).join(' · ')||'Support team'),'muted'));if(t.guestTeacherName)p.append(el('small',t.guestTeacherName+' · Guest teacher in place of '+t.guestFor,'muted'));p.append(Object.assign(button('← Teachers',()=>go({tab:'teachers',class:t.classId||'X'})),{className:'teacher-profile-back'}));
 renderCreditBadge(p,{staffId:id,read:readContributionCredits,open:key=>go({tab:'credits',member:key})});
 const contacts=el('details',undefined,'panel teacher-profile-contact');contacts.id='teacher-contact-details';contacts.append(el('summary','Contact & other details'));if(t.email)contacts.append(el('p','Email: '+t.email));renderStaffContact(contacts,mission.staffContacts?.[id]||t);
 renderUpcomingRemedialClasses(header,mission,{teacherIds:teacherIdentityIds(id,faculty,mission)});
 const identities=teacherIdentityIds(id,faculty,mission),threads=conversationThreads(mission,draft,faculty).filter(thread=>identities.includes(thread.context?.teacherId)||thread.participantIds.some(key=>identities.includes(key))),inbox=threads.filter(thread=>!thread.progress.closed&&thread.progress.awaiting.some(key=>identities.includes(key))),strips=el('div',undefined,'teacher-notification-strips');strips.id='teacher-notifications';const conversations=button('',()=>go({tab:'conversations',inbox:id}));conversations.className='teacher-conversation-strip profile-notification-strip';conversations.append(el('strong','Conversations'),el('span',String(inbox.length),'profile-notification-count'),el('small',threads[0]?.messages?.at(-1)?.notes?.replace(/\s+/g,' ').slice(0,120)||(inbox.length+' awaiting feedback · open inbox')));strips.append(conversations);$('mission-view').append(strips);renderTeamNewsStrip(strips,newsContext());
 const rolesHost=panel();rolesHost.id='teacher-roles-responsibilities';rolesHost.classList.add('teacher-profile-roles');
 const mcqContribution=panel();renderTeacherMCQParticipation(mcqContribution,{mission,draft,teacherIds:identities,onStudent:key=>go({student:key,reviewStaff:id})});
 const meeting=panel('Student academic progress'),scopedConversations=el('section',undefined,'panel');scopedConversations.id='teacher-scoped-conversations';if(!teacherViews.has(id))teacherViews.set(id,{});meeting.id='teacher-academic-progress';const teacherReview=renderTeacherMeeting(meeting,id,faculty,mission,people(),{rolesHost,rolesTitle:'Roles & responsibilities',onConversationScope:context=>renderConversationArea(scopedConversations,conversationContext({...context,teacherId:id}),conversationUI()),state:teacherViews.get(id),onTeacher:openTeacherProfile,onStudent:(key,subjects,parent,extra={})=>{if(parent)renderStudent(key,{parent,teacherId:id,subjects,...extra});else go({student:key,reviewStaff:id,...(subjects?{subject:subjects}:{})});}});
 if(editable()&&(id.startsWith('support:')||faculty.classes?.[id.split(':')[0]]?.teachers?.[id.split(':')[1]])){
  const hasSubjects=teacherResponsibilities(id,faculty,mission).subjects.length>0;
  rolesHost.append(button(hasSubjects?'Edit faculty details & assignments':'Set up teaching assignments',()=>go({tab:'faculty-editor',editFaculty:id})));
 }
 $('mission-view').append(scopedConversations);renderSupportResponsibilities(rolesHost,mission,draft,id);const temporary=teacherResponsibilities(id,faculty,mission).subjects.filter(a=>a.temporary);if(temporary.length)rolesHost.append(el('p','Temporary coverage: '+[...new Set(temporary.map(a=>a.classId+'-'+draft.classes[a.classId]?.sections?.[a.sectionId]?.name))].join(', '),'temporary-teacher-note'));
 const pending=[];for(const[rid,r]of entries(mission.reportRequests).filter(([,r])=>r.status!=='cancelled'))for(const target of requestProgress(rid,r,mission).filter(t=>identities.includes(t.staffId))){const person=people()[r.studentKey];if(person)pending.push({rid,r,target,person});}
 if(pending.length){const reports=panel('Requested student progress');reports.id='teacher-pending-reports';const remaining=pending.filter(x=>!x.target.reported).length;if(remaining)rolesHost.append(button(`${remaining} pending student reports · open list`,()=>reports.scrollIntoView({behavior:'smooth'})));reports.append(el('p',`${remaining} pending · ${pending.length-remaining} reported`,remaining?'pending-report-notice':'reported'));for(const{rid,r,target,person}of pending.sort((a,b)=>Number(a.target.reported)-Number(b.target.reported)||a.person.section.localeCompare(b.person.section)))reports.append(markStudentPhoto(button(`${person.classId}-${person.section} · ${person.name} · ${target.subjectId?person.subjectCatalog?.[target.subjectId]?.name||target.subjectId:'CT'} · ${target.reported?'Progress reported':'Teacher has not reported progress'} · Principal: ${r.notes}`,()=>teacherReview.openStudent(r.studentKey,target.subjectId||'',{request:rid,target:target.targetId})),r.studentKey));}
 const awaiting=teacherConversation(mission.records,identities).pending.length;if(awaiting)conversations.title=awaiting+' earlier Principal comments awaiting reply';
 const earlier=el('details',undefined,'panel earlier-conversations');earlier.append(el('summary','Earlier teacher remarks · general profile discussion'));const oldDiscussion=el('div');earlier.append(oldDiscussion);$('mission-view').append(earlier);renderTeacherDiscussion(oldDiscussion,{teacherId:id,teacher:t,identities:identities.map(key=>({id:key,name:staff()[key]?.name,classId:staff()[key]?.classId})),mission,principal:!!editable(),onPrincipalLogin:signInPrincipalHere,onStaff:submitPINUpdate,onPrincipal:async values=>{const next=clone(mission);next.records||={};next.records[uid('record')]={kind:'faculty_comment',date:today(),studentKey:'',staffId:id,sectionKey:'',subjectId:values.subjectId||'',notes:values.notes,outcome:'',visibility:'general',authorId:'principal',authorName:'Principal',authorRole:'principal',updatedAt:Date.now()};await save(next,mission.revision);}});
 $('mission-view').append(contacts);
}

function renderTasks(list,title){const p=panel(title),b=table(p,['Task','Student / Section','Assigned staff','Due','Status / outcome','Action']);for(const[id,t]of list.sort((a,b)=>a[1].due.localeCompare(b[1].due))){const row=el('tr');cell(row,t.title);const linked=cell(row,'');if(people()[t.studentKey])linked.append(markStudentPhoto(button(people()[t.studentKey].name,()=>go({student:t.studentKey})),t.studentKey));else linked.textContent=t.sectionKey||'General';cell(row,'').append(button(staffName(t.staffId),()=>go({staff:t.staffId})));cell(row,t.due);cell(row,`${t.status}${!['done','cancelled'].includes(t.status)&&t.due<today()?' · OVERDUE':''}${t.outcome?' · '+t.outcome:''}`);if(editable())cell(row,'').append(button('Edit',()=>editTask(id)),button('Remove',()=>remove('tasks',id)));b.append(row);}if(!list.length)p.append(el('p','No actions recorded.','muted'));return p;}
function renderRecords(list,title){if(!list.length&&!editable())return;const p=panel(title);for(const[id,r]of list.sort((a,b)=>b[1].date.localeCompare(a[1].date)||(b[1].updatedAt||0)-(a[1].updatedAt||0))){const card=el('div',undefined,'record-card');card.append(el('strong',`${r.date} · ${RECORD_KINDS[r.kind]}`),el('p',r.notes),el('p',r.outcome||''),el('small',`${r.staffId?staffName(r.staffId):r.authorName||'Principal'} · ${r.visibility==='restricted'?'Restricted note':'Staff progress note'}`));if(r.authorRole)card.append(el('small',`Role: ${r.authorRole.replaceAll('_',' ')}${r.subjectId?' · '+r.subjectId:''}`));if(r.taggedStaffId&&staff()[r.taggedStaffId])card.append(button('Tagged: '+staffName(r.taggedStaffId),()=>go({staff:r.taggedStaffId})));if(r.replyTo)card.append(el('small','Reply to action: '+(mission.tasks?.[r.replyTo]?.title||r.replyTo)));for(const line of monitoringDetailLines(r))card.append(el('p',line,'monitor-detail'));if(entries(r.history).length){const details=el('details'),summary=el('summary','Earlier saved versions');details.append(summary);for(const[,v]of entries(r.history))details.append(el('p',`${date(v.at)} · ${v.by}: ${v.notes} ${v.outcome||''}`));card.append(details);}if(r.evidenceUrl){const a=el('a','Open evidence');a.href=r.evidenceUrl;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}if(people()[r.studentKey])card.append(button('Student profile',()=>go({student:r.studentKey})));if(staff()[r.staffId])card.append(button('Faculty profile',()=>go({staff:r.staffId})));if(editable())card.append(button('Edit',()=>editRecord(id)),button('Remove',()=>remove('records',id)));p.append(card);}if(!list.length)p.append(el('p','No monitoring notes recorded.','muted'));}
function renderArea(tab){
 if(tab==='pb1-under-15'){
  const section=panel();
  if(!canBrowse()){section.append(el('p','Sign in or open Staff View to see PB-1 marks.'));return;}
  const report=pb1Report(draft,mission,staff(),undefined,id=>teacherIdentityIds(id,faculty,mission).sort()[0]||id);
  renderPB1Under15(section,pb1Under15Rows(report)).open=true;
  return;
 }
 if(tab==='study-material'){
  const section=panel();
  if(!canBrowse()){section.append(el('p','Open Staff View or sign in as Principal to view the distribution register.'));return;}
  const call=(action,values)=>editable()?staffAPI(action,values):sharedAPI(action,values);
  renderStudyMaterial(section,{
   read:values=>call('study-material-read',values)
  });
  return;
 }
 if(tab==='subject-students'){renderSubjectStudents();return;}
 if(tab==='faculty-editor'){if(!editable()){panel('Principal access required').append(el('p','Sign in as Principal to manage faculty.'));return;}renderFacultyEditor(panel(),{faculty,mission,draft,staffId:route().get('editFaculty')||'',initialClass:route().get('class')||'X',open:id=>go({tab:'faculty-editor',...(id?{editFaculty:id}:{})}),profile:id=>go({staff:id}),pins:()=>$('mission-pin-settings').click(),save:async values=>{if(busy)throw Error('Wait for the current save.');busy=true;document.documentElement.dataset.portalBusy='true';try{const {result,fresh}=await saveFacultyWithRefresh(()=>staffAPI('save-faculty',values),()=>Promise.all([api.get(api.ref(db,'cbse/facultyDraft')),api.get(api.ref(db,'cbse/mission'))]));faculty=fresh[0].val();mission=fresh[1].val();go({staff:result.staffId});message('Faculty details, photo, contacts, assignments and responsibilities saved privately.','success');}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}});return;}

 if(tab==='news'){if(!canBrowse())return;renderTeamNewsPage(panel(),{...newsContext(),newsId:route().get('news')||'',compose:route().get('compose')==='1'});return;}
 if(tab==='mcq'){if(!canBrowse()){panel('Staff access required').append(el('p','Open staff view or sign in as Principal to use the private shared MCQ bank.'));return;}const mcqRoute=location.hash,mcqClass=route().get('mcqClass')||'',mcqState='mcq-workspace:'+mcqClass;if(!teacherViews.has(mcqState))teacherViews.set(mcqState,{});renderMCQPage(panel(),{classId:mcqClass,mode:route().get('mcq')||'bank',state:teacherViews.get(mcqState),resetMCQState:epoch=>{for(const [key,state]of teacherViews)if(key.startsWith('mcq-workspace:'))Object.assign(state,{selectedQuestions:{},contributorIds:[],paperId:'',lastScore:null,questionBankEpoch:epoch});},entryState:teacherViews.get('mcq-entry')||{},enter:(mode,selection)=>{const key='mcq-workspace:'+selection.classId,current=teacherViews.get(key)||{};if(current.subjectId!==selection.subjectId){current.selectedQuestions={};current.targetStudentKeys=[];delete current.paperId;delete current.lastScore;}if(mode==='paper'&&!selection.studentSpecific)current.targetStudentKeys=[];Object.assign(current,{staffId:selection.staffId,subjectId:selection.subjectId,studentSpecific:!!selection.studentSpecific});teacherViews.set(key,current);teacherViews.set('mcq-entry',selection);const destination={tab:'mcq',mcq:mode,mcqClass:selection.classId};if(location.hash.slice(1)===new URLSearchParams(destination).toString())render(true);else go(destination);},draft,faculty,mission,currentMission:()=>mission,refreshRoster:async()=>{if(editable())await reloadPrincipalRoster();else{const until=Date.now()+16000;while(viewLoading){if(Date.now()>until)throw Error('Student records are still loading. Please retry shortly.');await new Promise(resolve=>setTimeout(resolve,100));}await loadSharedView(true);}if(viewError)throw Error(viewError);return {draft,faculty,mission,staff:staff()};},staff:staff(),principal:!!editable(),read:values=>editable()?staffAPI('mcq-read',{...values,classId:mcqClass}):sharedAPI('mcq-read',{...values,classId:mcqClass}),navigate:(mode,selected=mcqClass)=>go({tab:'mcq',mcq:mode,...(selected?{mcqClass:selected}:{})}),submit:(operation,values)=>submitMCQ(operation,{...values,classId:operation==='mcq-report-publish'?values.classId:mcqClass})}).then(()=>{if(location.hash===mcqRoute)restorePrincipalScroll();});return;}
 if(tab==='remedial'||tab==='timetable'){if(!teacherViews.has('remedial-planner'))teacherViews.set('remedial-planner',{});remedialBoardRefresh=renderRemedialPlanner(panel(),{showCompleted:showCompletedRemedial,reportPlan:route().get('reportPlan'),reportDate:route().get('reportDate'),reviewPlan:route().get('reviewPlan'),reviewDate:route().get('reviewDate'),draft,faculty,mission,state:teacherViews.get('remedial-planner'),principal:!!editable(),calendar:route().get('remedialView')==='calendar',pinStaff:pinDirectory,currentMission:()=>mission,submit:async values=>{if(busy)throw Error('Wait for the current save.');busy=true;document.documentElement.dataset.portalBusy='true';const token=generation;try{const response=editable()?await staffAPI('remedial-principal',values):await sharedAPI('pin-submit',{...values,operation:'remedial-plan',...(['edit','cancel','observe','complete','amend-attendance','evidence','delete'].includes(values.operation)?{planOperation:values.operation}:{})});if(token!==generation)throw Error('Your session changed. Check the saved plans before retrying.');if(values.operation==='evidence')return response;if(editable())principalNotificationPanel?.refresh();if(!response.needsCoordination){if(Object.hasOwn(response,'plan')){if((mission.revision||0)<=response.missionRevision){mission={...mission,revision:response.missionRevision,remedialPlans:{...mission.remedialPlans}};if(response.plan)mission.remedialPlans[response.planId]=response.plan;else delete mission.remedialPlans[response.planId];}remedialBoardRefresh?.();}else if(editable()){const fresh=await api.get(api.ref(db,'cbse/mission'));mission=fresh.val()||mission;}else await loadSharedView(true);}return response;}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}}).refresh;return;}
 if(tab==='conversations'){renderConversationDashboard(panel(),conversationUI(),{threadId:route().get('thread')||'',inbox:route().get('inbox')||''});return;}
 if(tab==='credits'){renderContributionCredits(panel(),{staff:staff(),students:people(),principal:!!editable(),staffId:route().get('member')||'',claimId:route().get('claim')||'',read:readContributionCredits,claim:values=>submitContributionCredit('claim',values),evidence:values=>staffAPI('credits-principal',{...values,operation:'evidence'}),review:values=>submitContributionCredit('review',values)});return;}
 if(tab==='holidays'){renderMissionHolidays(panel());return;}
 if(tab==='winter-timetable'){if(!teacherViews.has('exam-centre-attendance'))teacherViews.set('exam-centre-attendance',{});const winterState=teacherViews.get('exam-centre-attendance'),linkedDay=route().get('day');if(/^(?:[1-9]|10)$/.test(linkedDay||''))winterState.winterDay=Number(linkedDay);renderWinterTimetable(panel(),{draft,initialDay:/^(?:[1-9]|10)$/.test(linkedDay||'')?linkedDay:undefined,academicProgress:key=>studentProgress(key,mission,draft),initialClass:route().get('class')||(linkedDay?'X':''),attendance:{staff:staff(),principal:!!editable(),state:teacherViews.get('exam-centre-attendance'),read:values=>editable()?staffAPI('exam-attendance-read',values):sharedAPI('exam-attendance-read',values),save:submitExamAttendance,renderStudentTile:person=>{const student=people()[person.key];return student?personCard(person.key,student,true):null;},onStudent:key=>go({student:key})}});return;}
 if(tab==='board-dates'){if(!teacherViews.has('exam-centre-attendance'))teacherViews.set('exam-centre-attendance',{});renderBoardDateSheet(panel(),{draft,gate:route().get('gate')!=='0',initialDate:route().get('date')||'',initialPaper:route().get('paper')||'',initialClass:route().get('class')||'',exam:route().get('exam')||'cbse',attendance:{staff:staff(),principal:!!editable(),state:teacherViews.get('exam-centre-attendance'),read:values=>editable()?staffAPI('exam-attendance-read',values):sharedAPI('exam-attendance-read',values),save:submitExamAttendance,renderStudentTile:person=>{const student=people()[person.key];return student?personCard(person.key,student,true):null;},onStudent:key=>go({student:key})}});return;}
 if(tab==='team-x-timetable'){if(!teacherViews.has('team-x-timetable'))teacherViews.set('team-x-timetable',{});renderTeamXTimetable(panel(),{faculty,state:teacherViews.get('team-x-timetable')});return;}
 if(tab==='teachers'){renderTeacherDirectory();return;}
 if(tab!=='academics'&&tab!=='grading'){const details=el('details',undefined,'panel');details.append(el('summary','View CT & Co-CT section teams'));renderSectionTeams(details,draft,faculty,{onTeacher:openTeacherProfile,mission});$('mission-view').append(details);}
 if(tab==='academics'){if(!academicViews.has(location.hash))academicViews.set(location.hash,{});const p=panel();renderAcademicDashboard(p,people(),mission,{showAttendanceRemarks,state:academicViews.get(location.hash),staff:staff(),supportFor:(person,subject)=>supportTeam(mission,faculty,person.classId,person.sectionId,[subject]),teamFor:person=>sectionTeam(faculty,person.classId,person.sectionId,person.section,mission),onStudent:(key,subject)=>go({student:key,...(subject?{subject}:{})}),onTeacher:openTeacherProfile,onAssignTeacher:editable()?editAllocation:undefined,classId:route().get('class')||'',section:route().get('section')||'',stream:route().get('stream')||''});return;}
 if(MONITOR_AREAS[tab]){renderMonitoringArea(tab);return;}
 if(tab==='grading'){const p=panel('Colour thresholds');p.append(el('p','Imported monthly /40 results use the workbook pattern: below 10 Critical, below 13 Fail, below 18 Borderline, 18+ Secure pass. Global percentage defaults below apply to other results.','muted'));p.append(el('p',`Default academic: Red below ${mission.settings.redBelow}%, Green from ${mission.settings.greenFrom}%. Attendance thresholds are separate.`),button('Edit global defaults',editGlobalThresholds),button('Add subject / examination rule',()=>editGradeRule()));const b=table(p,['Class','Subject','Examination','Red below','Green from','Action']);for(const[id,r]of entries(mission.gradingRules)){const row=el('tr');cell(row,r.classId);cell(row,r.subjectId||'All subjects');cell(row,mission.exams?.[r.examId]?.name||'All examinations');cell(row,r.redBelow+'%');cell(row,r.greenFrom+'%');cell(row,'').append(button('Edit',()=>editGradeRule(id)),button('Remove',()=>remove('gradingRules',id)));b.append(row);}return;}
 if(tab==='tasks'){panel('Team actions').append(button('Assign task',()=>editTask(),true));renderTasks(entries(mission.tasks),'All actions · faculty, CT/Co-CT, counsellor and PRT');return;}
 if(tab==='records'){const p=panel('Monitoring & weekly reviews');p.append(button('Add monitoring record',()=>editRecord(),true));const filter=el('input');filter.type='date';filter.setAttribute('aria-label','Show records from date');p.append(el('p','Use the date filter to review a week or meeting period.','muted'),filter);const draw=()=>{const existing=$('mission-view').lastElementChild;if(existing!==p)existing.remove();renderRecords(entries(mission.records).filter(([,r])=>!filter.value||r.date>=filter.value),'Recorded observations and support');};filter.onchange=draw;draw();return;}
 if(tab==='exams'){const p=panel('Tests & examinations');p.append(button('Add test / PB examination',()=>editExam(),true));const b=table(p,['Test','Class','Type','Date','Action']);for(const[id,e]of entries(mission.exams)){const row=el('tr');for(const v of [e.name,e.classId,e.type,e.date])cell(row,v);cell(row,'').append(button('Edit',()=>editExam(id)),button('Remove',()=>remove('exams',id)));b.append(row);}return;}
 if(tab==='support'){const p=panel('Support team / co-opted members');p.append(el('p',`${entries(mission.staff).filter(([id,t])=>t.status==='active'&&teacherIdentityIds('support:'+id,faculty,mission)[0]==='support:'+id).length} active support members. These records are separate from the subject faculty CSV.`));p.append(button('Add support-team member',()=>editSupport(),true),button('Co-opted / Support Members · unified editor',()=>go({tab:'faculty-editor'})));const b=table(p,['Name','Role','Assigned class / sections','Expertise','Status','Profile','Action']);for(const[id,t]of entries(mission.staff).filter(([id])=>teacherIdentityIds('support:'+id,faculty,mission)[0]==='support:'+id)){const row=el('tr');for(const v of [staffName('support:'+id),supportRoleLabel(t.kind),supportClasses(mission,draft,'support:'+id).map(s=>s.classId+'-'+s.name).join(', ')||'Not assigned',t.subjects,t.status==='active'?'Active':'Inactive'])cell(row,v);cell(row,'').append(button('Open',()=>go({staff:`support:${id}`})));cell(row,'').append(button('Edit',()=>editSupport(id)),button('Remove',()=>remove('staff',id)));b.append(row);}return;}
 if(tab==='timetable'){const p=panel('Break / remedial class timetable');p.append(button('Add timetable slot',()=>editSlot(),true));const b=table(p,['Day','Time','Class / Section','Teacher','Room / purpose','Action']);for(const[id,t]of entries(mission.timetable).sort((a,b)=>a[1].weekday-b[1].weekday||a[1].start.localeCompare(b[1].start))){const row=el('tr');for(const v of [['','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][t.weekday],`${t.start}–${t.end}`,`${t.classId}-${draft.classes[t.classId]?.sections?.[t.sectionId]?.name||t.sectionId}`,staffName(t.staffId),`${t.room} · ${t.purpose}`])cell(row,v);cell(row,'').append(button('Edit',()=>editSlot(id)),button('Remove',()=>remove('timetable',id)));b.append(row);}return;}
 panel('Choose a Mission area');
}
function field(name,label,value='',{type='text',required=false,max=200,step,min,maximum}={}){const wrap=el('label',label),input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.name=name;input.value=value;input.required=required;input.maxLength=max;if(step)input.step=step;if(min!==undefined)input.min=min;if(maximum!==undefined)input.max=maximum;wrap.append(input);$('mission-fields').append(wrap);return input;}
function select(name,label,items,value='',required=false){const wrap=el('label',label),input=el('select');input.name=name;input.required=required;options(input,items,value);wrap.append(input);$('mission-fields').append(wrap);return input;}
const studentOptions=()=>[['','No individual student'],...entries(people()).map(([id,p])=>[id,`${p.classId}-${p.section} · ${p.roll} · ${p.name}`])];
const staffOptions=()=>[['','-- Select staff --'],...entries(staff()).filter(([,s])=>s.status==='active').map(([id,s])=>[id,`${s.name} (${s.classId||s.kind})`])];
const sectionOptions=()=>[['','No section'],...entries(draft.classes).flatMap(([cl,c])=>entries(c.sections).map(([id,s])=>[`${cl}:${id}`,`${cl}-${s.name}`]))];
function editor(title,setup,onSave,saveLabel='Save'){if(!editable()||busy)return;editorRevision=mission.revision;editorSave=onSave;$('mission-save').textContent=saveLabel;$('mission-editor-title').textContent=title;$('mission-fields').replaceChildren();$('mission-editor-error').hidden=true;setup();$('mission-editor').showModal();}
async function save(next,expected=mission?.revision){const auditId=uid('contact');if(!editable()||busy)throw Error('Wait for the current save or sign in.');validateMission(next,draft,faculty);const token=generation;busy=true;document.documentElement.dataset.portalBusy='true';$('mission-save').disabled=true;try{const result=await api.runTransaction(api.ref(db,'cbse/mission'),current=>{if((current?.revision||0)!==expected)return;const planned=clone(next),changedAt=Date.now();recordContactChanges(current||{},planned,{id:'principal',name:'Principal'},changedAt,auditId);return {...planned,revision:expected+1,updatedAt:changedAt};},{applyLocally:false});if(!result.committed)throw Error('Mission data changed in another session. Close this form and review the latest data before trying again.');if(token!==generation)return false;mission=result.snapshot.val();render();message('Mission record saved privately.','success');return true;}finally{busy=false;document.documentElement.dataset.portalBusy='false';$('mission-save').disabled=false;}}
async function commit(field,id,value){const next=clone(mission);next[field]||={};next[field][id]=value;return save(next,editorRevision);}
function formObject(form,fields){return Object.fromEntries(fields.map(k=>[k,String(form.get(k)||'').trim()]));}
function editGradeRule(id){const r=mission.gradingRules?.[id]||{classId:'X',subjectId:'',examId:'',redBelow:mission.settings.redBelow,greenFrom:mission.settings.greenFrom};editor('Subject / examination colour rule',()=>{const cl=select('classId','Class',[['X','Class X'],['XII','Class XII']],r.classId);const subject=select('subjectId','Subject',[['','All subjects']],''),exam=select('examId','Examination',[['','All examinations']],'');const update=()=>{const names={};for(const[,s]of entries(draft.classes[cl.value]?.sections))for(const[id,p]of entries(s.subjects))names[id]=p.name;options(subject,[['','All subjects'],...entries(names)],cl.value===r.classId?r.subjectId:'');options(exam,[['','All examinations'],...entries(mission.exams).filter(([,e])=>e.classId===cl.value).map(([id,e])=>[id,e.name])],cl.value===r.classId?r.examId:'');};cl.onchange=update;update();field('redBelow','Red below (%)',r.redBelow,{type:'number',required:true,min:0,maximum:100,step:'0.1'});field('greenFrom','Green from (%)',r.greenFrom,{type:'number',required:true,min:0,maximum:100,step:'0.1'});},form=>commit('gradingRules',id||uid('grading'),{...formObject(form,['classId','subjectId','examId']),redBelow:Number(form.get('redBelow')),greenFrom:Number(form.get('greenFrom'))}));}
function downloadPrivate(name,text,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function editMeeting(key){
 const saved=mission.students?.[key]||{gender:'unknown',guardian:'',phones:'',location:''};
 editor('Online home visit / One to one VC',()=>{
  field('meetingLink','Google Meet link',saved.meetingLink||'',{max:100,type:'url'});
  $('mission-fields').append(el('p',`Student / parent email: ${saved.email||'No email saved'}`),el('p','Paste the link from this student’s individual Google Calendar event. Invite the approved account and review access settings in Google Meet.'));
 },form=>{const link=meetingLink(String(form.get('meetingLink')||''));if(link&&entries(mission.classMeetings).some(([,m])=>m.meetingLink===link))throw Error('Use a separate link from Class VC.');if(link&&entries(mission.students).some(([other,p])=>other!==key&&p.meetingLink===link))throw Error('This meeting link belongs to another student.');return commit('students',key,{...saved,meetingLink:link});});
}

function renderTransferRecords(parent,r){
 const section=panel('Transfer Certificate records',parent),classId=r.get('class'),group=r.get('section'),rolls=(r.get('rolls')||'').split(',').filter(Boolean);
 const roster=Object.values(people()),transfers=mission.studentTransfers||{};
 const students=rolls.map(roll=>roster.find(student=>student.classId===classId&&student.section===group&&String(student.roll)===roll));
 const openStudent=student=>go({tab:'student-tc',class:student.classId,section:student.section,rolls:String(student.roll),date:transfers[student.key]?.date||today()});
 const studentLabel=student=>student.name+' · '+student.classId+'-'+student.section+' · Roll '+student.roll;
 if(!rolls.length||students.some(student=>!student)){
  if(rolls.length)section.append(el('p','Some students in the link could not be found. Search the current roster below.'));
  const label=el('label','Search by student name or roll number'),search=el('input'),results=el('div',undefined,'actions');
  search.type='search';label.append(search);
  search.oninput=()=>{
   const query=search.value.trim();
   results.replaceChildren();
   if(!query)return;
   const found=roster.filter(student=>matches(studentLabel(student),query));
   for(const student of found.slice(0,25))results.append(button(studentLabel(student),()=>openStudent(student)));
   if(!found.length)results.append(el('p','No matching students.'));
   else if(found.length>25)results.append(el('p','Showing 25 results. Refine your search.'));
  };
  section.append(label,results,el('h3','Saved Transfer Certificates'));
  const saved=roster.filter(student=>transfers[student.key]?.date);
  if(!saved.length)section.append(el('p','No Transfer Certificate records saved.'));
  else{
   const body=table(section,['Student','Class / roll','Status / reason','Action']);
   for(const student of saved){
    const row=body.insertRow();
    row.insertCell().textContent=student.name;
    row.insertCell().textContent=student.classId+'-'+student.section+' · '+student.roll;
    row.insertCell().textContent=transferLabel(transfers[student.key]);
    row.insertCell().append(button('Edit TC date',()=>openStudent(student)));
   }
  }
  return;
 }
 section.append(button('View all TC records',()=>go({tab:'student-tc'})));
 const form=el('form'),label=el('label','TC effective date'),dateInput=el('input'),status=el('p'),submit=el('button','Save TC records','primary');
 dateInput.type='date';dateInput.required=true;dateInput.value=r.get('date')||today();label.append(dateInput);
 status.setAttribute('role','status');
 for(const student of students)section.append(el('p',student.name+' · Class '+classId+'-'+group+' · Roll '+student.roll));
 form.append(label,submit,status);section.append(form);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled||!editable()||!transferDateValid(dateInput.value))return;
  submit.disabled=true;
  const token=generation;
  try{
   const result=await staffAPI('student-tc-principal',{cases:rolls.map(roll=>({classId,section:group,roll,date:dateInput.value}))});
   if(token!==generation)return;
   mission.studentTransfers={...mission.studentTransfers,...result.transfers};
   mission.revision=Math.max(mission.revision,result.revision);
   status.textContent='TC records saved in Mission and PB-2 attendance.';
  }catch(error){status.textContent=error.message;}
  finally{submit.disabled=false;}
 };
}

function editContact(key){
 const contact=mission.students?.[key]||{gender:'unknown',guardian:'',phones:'',location:''};openPINContact({person:people()[key],contact,staff:staff(),principal:true,scope:'profile',onSubmit:savePrincipalContact});
}
async function savePrincipalContact(values){
 if(!editable()||busy)throw Error('Sign in as Principal and wait for the current save.');const token=generation,position={left:window.scrollX,top:window.scrollY};busy=true;document.documentElement.dataset.portalBusy='true';
 try{const result=await staffAPI('contact-principal',values);if(result?.ok!==true||result.studentKey!==values.studentKey||!result.contact)throw Error('Contact update was not confirmed. Reopen this student to check before retrying.');if(token!==generation)throw Error('Your session changed. Reopen the student to check whether the contact was saved.');mission.students||={};mission.students[values.studentKey]={...mission.students[values.studentKey],...result.contact};mission.revision=Math.max(mission.revision||0,result.missionRevision||0);setTimeout(()=>{if(token!==generation)return;render(true);window.scrollTo({...position,behavior:'instant'});message('Contact details saved successfully.','success');},0);return {ok:true};}finally{busy=false;document.documentElement.dataset.portalBusy='false';}
}

function editExam(id){const e=mission.exams?.[id]||{name:'',classId:'X',type:'test',date:today()};editor('Test / examination',()=>{field('name','Test name',e.name,{required:true,max:100});select('classId','Class',[['X','Class X'],['XII','Class XII']],e.classId);select('type','Type',['test','PB-1','PB-2','weekly','mock','monthly'].map(v=>[v,v]),e.type);field('date',e.datePrecision==='month'?'Examination month (exact date not supplied)':'Date',e.date,{type:e.datePrecision==='month'?'month':'date',required:true});},form=>commit('exams',id||uid('exam'),({...e,...formObject(form,['name','classId','type','date'])})));}
function editMark(key,id){const p=people()[key],mark=mission.marks?.[id]||{examId:'',subjectId:'',score:'',maximum:100,absent:false};editor('Record subject marks',()=>{const exam=select('examId','Examination',[['','-- Select examination --'],...entries(mission.exams).filter(([,e])=>e.classId===p.classId).map(([id,e])=>[id,`${e.name} · ${e.date}`])],mark.examId,true);const subject=select('subjectId','Subject',[['','-- Select subject --'],...entries(p.subjects).map(([id])=>[id,p.subjectCatalog[id]?.name||id])],mark.subjectId,true);if(mark.importSource==='monthly_workbook_v1'){exam.disabled=true;subject.disabled=true;}select('absent','Attendance',[['false','Appeared'],['true','Absent']],String(mark.absent));field('score','Marks obtained',mark.score,{type:'number',min:0,step:'0.01'});const maximum=field('maximum','Maximum marks',mark.maximum,{type:'number',required:true,min:0.01,maximum:1000,step:'0.01'});if(mark.importSource==='monthly_workbook_v1')maximum.readOnly=true;},form=>{const v=mark.importSource==='monthly_workbook_v1'?{examId:mark.examId,subjectId:mark.subjectId}:formObject(form,['examId','subjectId']);const absent=form.get('absent')==='true';const record={...mark,...v,studentKey:key,absent,inferredAbsent:absent?!!mark.inferredAbsent:false,score:absent||form.get('score')===''?null:Number(form.get('score')),maximum:Number(form.get('maximum')),updatedAt:Date.now()};return commit('marks',id||`mark_${key}_${v.examId}_${v.subjectId}`,record);});}
function editAttendance(key,id){const a=mission.attendance?.[id]||{date:today(),session:'school',status:'present'};editor('Attendance',()=>{field('date','Date',a.date,{type:'date',required:true});select('session','Session',[['school','School'],['remedial','Remedial']],a.session);select('status','Status',[['present','Present'],['absent','Absent'],['leave','Leave']],a.status);},form=>{const v={studentKey:key,...formObject(form,['date','session','status'])};const next=clone(mission);next.attendance||={};if(id)delete next.attendance[id];next.attendance[`attendance_${key}_${v.date}_${v.session}`]=v;return save(next,editorRevision);});}
function editRecord(id,studentKey='',staffId='',initialKind='weekly',initialSection=''){const r=mission.records?.[id]||{kind:initialKind,date:today(),studentKey,staffId,sectionKey:initialSection,subjectId:'',notes:'',outcome:'',evidenceUrl:'',visibility:'general'};editor('Monitoring / progress record',()=>{const kind=select('kind','Monitoring area',entries(RECORD_KINDS),r.kind);kind.onchange=()=>{if(kind.value==='counselling')$('mission-fields').querySelector('[name=visibility]').value='restricted';renderDetailFields(kind.value,r.details||{});};field('date','Date',r.date,{type:'date',required:true});select('studentKey','Student',studentOptions(),r.studentKey);select('staffId','Faculty / support member',staffOptions(),r.staffId);select('sectionKey','Section',sectionOptions(),r.sectionKey);field('subjectId','Subject / topic',r.subjectId,{max:100});field('notes','Observation / effort / comment',r.notes,{type:'textarea',required:true,max:3000});field('outcome','Outcome and next review',r.outcome,{type:'textarea',max:2000});field('evidenceUrl','Evidence link (HTTPS)',r.evidenceUrl,{type:'url',max:1000});select('visibility','Visibility',[['general','Assigned staff progress note'],['restricted','Restricted note — Principal / author']],r.kind==='counselling'?'restricted':r.visibility);renderDetailFields(r.kind,r.details||{});},form=>commit('records',id||uid('record'),{...r,...formObject(form,['kind','date','studentKey','staffId','sectionKey','subjectId','notes','outcome','evidenceUrl','visibility']),details:readDetailFields(form,form.get('kind')),authorId:r.authorId||'principal',authorName:r.authorName||'Principal',history:id?{...(r.history||{}),[uid('edit')]:{kind:r.kind,notes:r.notes,outcome:r.outcome,details:r.details||{},at:Date.now(),by:'Principal'}}:{},updatedAt:Date.now()}));}
function editTask(id,studentKey='',staffId='',initialCategory='remedial'){const t=mission.tasks?.[id]||{title:'',studentKey,staffId,sectionKey:'',category:initialCategory,due:today(),status:'open',outcome:''};editor('Assign / update team action',()=>{field('title','Task',t.title,{required:true});select('studentKey','Targeted student',studentOptions(),t.studentKey);select('sectionKey','Section',sectionOptions(),t.sectionKey);select('staffId','Responsible faculty / counsellor / PRT',staffOptions(),t.staffId,true);select('category','Support area',entries(RECORD_KINDS),t.category);field('due','Due / follow-up date',t.due,{type:'date',required:true});select('status','Status',['open','in_progress','done','cancelled'].map(v=>[v,v]),t.status);field('outcome','Outcome / next action',t.outcome,{type:'textarea',max:2000});},form=>commit('tasks',id||uid('task'),{...formObject(form,['title','studentKey','staffId','sectionKey','category','due','status','outcome']),updatedAt:Date.now()}));}
function editSupport(id){const t=mission.staff?.[id]||{name:'',kind:'counsellor',subjects:'',status:'active'};editor('Support-team member',()=>{field('name','Name',t.name,{required:true,max:120});select('kind','Role',[['counsellor','Counsellor'],['special_educator','Special educator'],['prt','PRT support partner'],['support','AI support'],['other_support','Other support']],t.kind);field('subjects','Support / expertise',t.subjects,{max:300});select('status','Status',[['active','Active'],['inactive','Inactive']],t.status);},form=>commit('staff',id||uid('support'),{...t,...formObject(form,['name','kind','subjects','status'])}));}
function editSlot(id){const t=mission.timetable?.[id]||{classId:'X',sectionId:'',weekday:1,start:'10:30',end:'11:00',staffId:'',room:'',purpose:''};editor('Break / remedial timetable slot',()=>{const section=select('section','Class / section',sectionOptions().filter(([id])=>id),`${t.classId}:${t.sectionId}`,true);select('weekday','Day',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((v,i)=>[String(i+1),v]),String(t.weekday));field('start','Start',t.start,{type:'time',required:true});field('end','End',t.end,{type:'time',required:true});select('staffId','Teacher',staffOptions(),t.staffId,true);field('room','Room',t.room,{max:100});field('purpose','Purpose',t.purpose,{required:true});},form=>{const[cl,sid]=String(form.get('section')).split(':');return commit('timetable',id||uid('slot'),{...formObject(form,['start','end','staffId','room','purpose']),classId:cl,sectionId:sid,weekday:Number(form.get('weekday'))});});}
function editAllocation(cl,sid,subjectId=''){editor('Assign subject teacher',()=>{select('subjectId','Subject',entries(draft.classes[cl].sections[sid].subjects).map(([id,s])=>[id,s.name]),subjectId,true);select('staffId','Teacher',staffOptions().filter(([id])=>!id||id.startsWith(cl+':')),'',true);},form=>commit('allocations',`${cl}_${sid}_${form.get('subjectId')}`,{classId:cl,sectionId:sid,...formObject(form,['subjectId','staffId'])}));}
async function remove(field,id){if(busy||!confirm('Remove this Mission record?'))return;if(field==='exams'&&entries(mission.marks).some(([,m])=>m.examId===id)){message('This examination has recorded marks. Edit it instead of removing it.','error');return;}const next=clone(mission);delete next[field][id];try{await save(next);}catch(e){message(e.message,'error');}}
$('mission-form').onsubmit=async e=>{e.preventDefault();try{if(!mission||mission.revision!==editorRevision)throw Error('Data changed while the form was open. Close and reopen the form.');if(await editorSave(new FormData(e.target))===false)return;$('mission-editor').close();$('mission-fields').replaceChildren();}catch(error){$('mission-editor-error').textContent=error.message;$('mission-editor-error').hidden=false;}};
$('mission-cancel').onclick=()=>{if(!busy)$('mission-editor').close();};$('mission-editor').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
function editGlobalThresholds(){editor('Red / Yellow / Green thresholds',()=>{for(const[key,label]of [['redBelow','Academic Red below (%)'],['greenFrom','Academic Green from (%)'],['attendanceRedBelow','Attendance Red below (%)'],['attendanceGreenFrom','Attendance Green from (%)']])field(key,label,mission.settings[key],{type:'number',required:true,min:0,maximum:100,step:'0.1'});},form=>{const next=clone(mission);for(const key of Object.keys(next.settings))next.settings[key]=Number(form.get(key));return save(next,editorRevision);});}
$('mission-thresholds').onclick=()=>go({tab:'grading'});
$('mission-backup').onclick=()=>{if(!mission)return;const url=URL.createObjectURL(new Blob([JSON.stringify(mission,null,2)],{type:'application/json'})),a=el('a');a.href=url;a.download='Mission_Perfect_100_Private.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
async function staffAPI(action,values={}){const controller=new AbortController();let timer;const timed=['remedial-principal','contact-principal'].includes(action);try{const request=(async()=>{const response=await fetch('/api/staff-access',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json',Authorization:`Bearer ${await user.getIdToken()}`},body:JSON.stringify({action,...values})});return await readStaffResponse(response);})();return await (timed?Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();const error=Error('timeout');error.name='AbortError';reject(error);},45000);})]):request);}catch(e){if(e.name==='AbortError')throw Error(action==='contact-principal'?'Save was not confirmed in time. Your entries are kept. Close and reopen this student to check before retrying.':'Saving timed out. Check your connection and retry.');throw e;}finally{clearTimeout(timer);}}
let pinAccess={},generatedPINs={},pinRoster=null;
function missingStaffPINs(roster,access){
 return entries(roster).filter(([id,person])=>person.status==='active'&&
  !access[person.pinOwnerId||id]?.pinSet&&access[person.pinOwnerId||id]?.enabled!==false);
}
function renderMissingStaffPINs(){
 const host=$('mission-missing-pin-list');
 const missing=missingStaffPINs(pinRoster,pinAccess);
 host.replaceChildren();
 if(!pinRoster)host.textContent='Loading staff roster…';
 else if(!missing.length)host.textContent='No initial PINs are missing.';
 else{
  host.append(el('p',missing.length+' staff need an initial PIN before Excel download.'));
  const list=el('ul');
  for(const name of [...new Set(missing.map(([,person])=>person.name))].sort((a,b)=>a.localeCompare(b)))
   list.append(el('li',name));
  host.append(list);
 }
 $('mission-generate-pins').disabled=!pinRoster||!missing.length;
 $('mission-download-pin-list').disabled=!pinRoster||!!missing.length;
}
function applyPINList(result){
 pinRoster=result.staff||{};
 pinAccess=result.access||{};
 generatedPINs=Object.fromEntries(entries(pinAccess).filter(([,record])=>record.pin).map(([id,record])=>[id,record.pin]));
 renderPINSettings();
}
let pinExcelLoader;
function loadPINExcel(){
 if(window.ExcelJS)return Promise.resolve(window.ExcelJS);
 return pinExcelLoader||=new Promise((resolve,reject)=>{
  const script=el('script');
  script.src='vendor/exceljs/exceljs.min.js';
  script.onload=()=>window.ExcelJS?resolve(window.ExcelJS):reject(Error('Excel support could not be loaded.'));
  script.onerror=()=>{script.remove();reject(Error('Excel support could not be loaded.'));};
  document.head.append(script);
 }).catch(error=>{pinExcelLoader=null;throw error;});
}
$('mission-download-pin-list').onclick=async()=>{
 if(!editable()||!$('mission-pins').open)return;
 const control=$('mission-download-pin-list'),notice=$('mission-pin-message');
 control.disabled=true;
 try{
  const [ExcelJS,result]=await Promise.all([loadPINExcel(),staffAPI('list')]);
  if(!editable()||!$('mission-pins').open)return;
  if(missingStaffPINs(result.staff,result.access).length){
   applyPINList(result);
   notice.textContent='Generate the missing PINs before downloading Excel.';
   return;
  }
  const conflicts=new Set((result.pinAudit?.duplicates||[]).flatMap(group=>group.accounts.map(account=>account.key)));
  const workbook=new ExcelJS.Workbook(),sheet=workbook.addWorksheet('Staff PINs',{views:[{state:'frozen',ySplit:1}]});
  sheet.columns=[{header:'Staff name',width:40},{header:'Active 3-digit PIN',width:22,style:{numFmt:'@'}},{header:'Status',width:29}];
  sheet.getRow(1).font={bold:true};
  let active=0;
  for(const [id,person] of entries(result.staff).sort(([,a],[,b])=>a.name.localeCompare(b.name))){
   const owner=person.pinOwnerId||id,access=result.access?.[owner];
   let pin='',status='No PIN set';
   if(access?.pinSet){
    if(!access.enabled)status='Disabled';
    else if(conflicts.has('staff:'+owner))status='PIN conflict';
    else if(!/^\d{3}$/.test(access.pin||''))status='Active PIN unavailable';
    else{pin=access.pin;status='Active';active++;}
   }
   sheet.addRow([person.name,pin,status]);
  }
  const bytes=await workbook.xlsx.writeBuffer();
  if(!editable()||!$('mission-pins').open)return;
  downloadPrivate('Staff_PIN_List_Private.xlsx',bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  notice.textContent=(sheet.rowCount-1)+' staff entries exported. '+active+' have an available active three-digit PIN.';
 }catch(error){notice.textContent=error.message;}
 finally{if($('mission-pins').open)renderMissingStaffPINs();}
};

function renderPINSettings(){
 renderMissingStaffPINs();
 $('mission-show-pin-list').textContent='Show PIN list';$('mission-pin-body').replaceChildren();
 for(const[id,t]of entries(pinRoster||staff()).filter(([,s])=>s.status==='active')){
  const row=el('tr');cell(row,t.name);cell(row,t.classId?`Class ${t.classId} faculty`:t.kind);const state=cell(row,pinAccess[id]?.enabled?'Enabled':pinAccess[id]?.pinSet?'Disabled':'Not set'),actions=cell(row,'');
  const input=el('input');input.type='password';input.inputMode='numeric';input.maxLength=3;input.pattern='[0-9]{3}';input.placeholder=pinAccess[id]?.pinSet?'New PIN to replace saved PIN':'Set initial 3-digit PIN';input.autocomplete='new-password';input.setAttribute('aria-label',`New PIN for ${t.name}`);input.value=generatedPINs[id]||'';
  const show=button('Show',()=>{input.type=input.type==='password'?'text':'password';show.textContent=input.type==='password'?'Show':'Hide';});
  const savePIN=button('Save PIN',async()=>{if(!/^[0-9]{3}$/.test(input.value)){$('mission-pin-message').textContent='Enter exactly three digits.';return;}savePIN.disabled=true;try{await staffAPI('set-pin',{staffId:id,pin:input.value});generatedPINs[id]=input.value;pinAccess[id]={enabled:true,pinSet:true};state.textContent='Enabled';renderMissingStaffPINs();$('mission-pin-message').textContent=`PIN saved for ${t.name}. Share it privately.`;}catch(error){$('mission-pin-message').textContent=error.message;}finally{savePIN.disabled=false;}});
  actions.append(input,show,savePIN,button('Disable',async()=>{try{await staffAPI('disable',{staffId:id});pinAccess[id]={...pinAccess[id],enabled:false};renderMissingStaffPINs();delete generatedPINs[id];input.value='';state.textContent='Disabled';$('mission-pin-message').textContent=`PIN access disabled for ${t.name}.`;}catch(error){$('mission-pin-message').textContent=error.message;}}));$('mission-pin-body').append(row);
 }
}
$('mission-pin-settings').onclick=async()=>{
 if(!editable())return;
 $('mission-pins').showModal();
 pinRoster=null;pinAccess={};generatedPINs={};
 $('mission-pin-body').replaceChildren();
 renderMissingStaffPINs();
 const notice=$('mission-pin-message');
 notice.textContent='Loading secure staff access…';
 try{
  const result=await staffAPI('list');
  if(!editable()||!$('mission-pins').open)return;
  applyPINList(result);
  notice.textContent=entries(pinRoster).length+' active staff listed.';
  loadPINDirectory();
 }catch(error){notice.textContent=error.message;}
};
$('mission-generate-pins').onclick=async()=>{
 if(!editable()||!$('mission-pins').open)return;
 $('mission-generate-pins').disabled=true;
 $('mission-download-pin-list').disabled=true;
 const notice=$('mission-pin-message');
 notice.textContent='Generating unique PINs for staff who need them…';
 try{
  const generated=await staffAPI('generate-pins');
  const result=await staffAPI('list');
  if(!editable()||!$('mission-pins').open)return;
  applyPINList(result);
  notice.textContent=generated.created.length+' PIN records added.';
 }catch(error){notice.textContent=error.message;}
 finally{if($('mission-pins').open)renderMissingStaffPINs();}
};
$('mission-pins').addEventListener('close',()=>{generatedPINs={};pinAccess={};pinRoster=null;$('mission-pin-body').replaceChildren();});
$('mission-close-pins').onclick=()=>$('mission-pins').close();
$('mission-copy-rules').onclick=async()=>{try{const text=await(await fetch('database.rules.json',{cache:'no-store'})).text();JSON.parse(text);try{await navigator.clipboard.writeText(text);message('Rules copied. Publish in Firebase, then Reload Mission.');}catch{$('mission-rules-text').hidden=false;$('mission-rules-text').value=text;$('mission-rules-text').select();}}catch{message('Could not load the prepared rules. Reload and try again.','error');}};
$('mission-mcq-shortcut').onclick=event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();go({tab:'mcq'});if(!canBrowse())render();};
$('mission-reload').onclick=()=>location.reload();window.addEventListener('hashchange',()=>{if(backing)backing=false;else if(routeTrail.at(-2)===location.hash)routeTrail.pop();else if(routeTrail.at(-1)!==location.hash)routeTrail.push(location.hash);render();if(route().has('class')&&(route().has('band')||route().has('gender'))&&!route().has('student'))requestAnimationFrame(()=>document.getElementById('class-student-list')?.scrollIntoView({block:'start'}));else if(document.activeElement!==$('mission-search-input'))scrollToResults();});
function clearPrivate(keepReviewState=false){principalNotificationPanel?.destroy();principalNotificationPanel=null;document.getElementById('principal-notification-host')?.remove();remedialBoardRefresh=null;for(const dialog of document.querySelectorAll('dialog[data-mcq-answer-key]'))dialog.close();for(const dialog of document.querySelectorAll('dialog[data-mcq-crop]'))dialog.close();for(const dialog of document.querySelectorAll('dialog[data-contact-editor]'))dialog.close();if(!keepReviewState){teacherViews.clear();academicViews.clear();}viewer=false;for(const stop of stops)stop();stops=[];principal=false;draft=null;faculty=null;mission=null;editorSave=null;editorRevision=0;$('mission-setup').hidden=true;$('mission-editor').close();$('mission-fields').replaceChildren();$('mission-pins').close();$('mission-pin-body').replaceChildren();render(true);}
$('mission-signout').onclick=async()=>{if(!busy){clearMCQSelectionDrafts();await authApi.signOut(auth);}};
function restorePrincipalScroll(){if(!editable()||principalLoginScroll===null)return;const top=principalLoginScroll,hash=location.hash;principalLoginScroll=null;requestAnimationFrame(()=>{if(location.hash===hash)window.scrollTo({top,behavior:'instant'});});}
async function waitForWorkingForm(token,event){while(token===generation&&event===authEvent&&(busy||document.querySelector('dialog[open], #mission-view form[data-portal-dirty="true"], #mission-view form[inert]')))await new Promise(resolve=>setTimeout(resolve,150));}
async function connectMission(){try{const[client,a,d]=await Promise.all([import('./firebase-client.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js')]);({auth,db}=client);authApi=a;api=d;
 api.onValue(api.ref(db,'cbse/public'),snapshot=>{published=snapshot.val();publicState='ready';if(!canBrowse())render();if(!canBrowse())message(viewPrivate()?'Principal roster preview · publish from Students feeding for public visibility.':published?'Published school information · open to everyone':'Awaiting publication · the Principal can publish the student roster.');},()=>{publicState='error';render();if(!canBrowse())message('Published information is currently unavailable. Please try again.','error');});
 authApi.onAuthStateChanged(auth,async current=>{const event=++authEvent,previousGeneration=generation;user=current;if(current&&viewer&&!principalLoginPending){await waitForWorkingForm(previousGeneration,event);if(previousGeneration!==generation||event!==authEvent)return;}const token=++generation;const keepWorkspace=!!current&&(principalLoginPending||viewer);if(current&&viewer&&principalLoginScroll===null)principalLoginScroll=scrollY;if(current||!viewer||principal)clearPrivate(keepWorkspace);else render();if(!current){loadSharedView(true);return;}try{const role=await api.get(api.ref(db,'cbse/adminUid'));if(token!==generation)return;if(role.val()!==current.uid){principalLoginPending=false;principalLoginScroll=null;loadSharedView(true);message('This account does not have Principal access.','error');return;}principal=true;loadPINDirectory();staffAPI('remember-view').catch(()=>{});
 const failure=error=>{if(token!==generation)return;principalLoginPending=false;principalLoginScroll=null;if(String(error.code||'').toLowerCase().includes('permission')){mission=null;render();api.get(api.ref(db,'cbse/adminUid')).then(snapshot=>{if(token!==generation)return;if(snapshot.val()===current.uid){$('mission-setup').hidden=false;message('You are signed in. Activate the full Mission workspace using the one-time steps below.');}else{generation++;clearPrivate();message('Principal access is no longer available for this account.','error');}}).catch(()=>{if(token!==generation)return;generation++;clearPrivate();message('Principal access is no longer available for this account.','error');});}else message(error.message||'Mission connection failed.','error');};
 for(const[path,set]of [['cbse/draft',value=>draft=value||emptyDraft()],['cbse/facultyDraft',value=>faculty=value||emptyFaculty()],['cbse/mission',value=>mission=value||emptyMission()]])stops.push(api.onValue(api.ref(db,path),snapshot=>{if(token!==generation)return;set(snapshot.val());if(editable()){principalLoginPending=false;$('mission-setup').hidden=true;message('Principal Mission workspace · private live monitoring');ensurePrincipalNotifications();}render();if(route().get('tab')!=='mcq')restorePrincipalScroll();},failure));
 }catch(e){principalLoginPending=false;principalLoginScroll=null;if(token===generation){if(!principal)loadSharedView(true);message(e.message||'Principal access could not be checked.','error');}}});
}catch{publicState='error';render();if(!canBrowse())message('The live connection is unavailable. Retrying the saved staff session…','error');}}
render();

function ensurePrincipalNotifications(){if(!editable()||principalNotificationPanel)return;const host=el('section');host.id='principal-notification-host';document.querySelector('.mission-status-row').after(host);principalNotificationPanel=createPrincipalNotificationPanel(host,{title:'Mission 100 notifications',read:values=>staffAPI('principal-notifications',{...values,scope:'mission'}),markSeen:values=>staffAPI('principal-notifications',{operation:'seen',...values,scope:'mission'})});}
function renderSummary(){
 const known=viewPrivate()||!!published,total=viewPrivate()?Object.keys(people()).length:entries(published?.sections).reduce((n,[,s])=>n+(Number(s.count)||0),0),sections=['X','XII'].reduce((n,cl)=>n+classSections(cl).length,0),box=$('mission-summary'),team=canBrowse()?missionTeamCounts(faculty,mission):null;box.replaceChildren();
 for(const[value,label]of [[known?total:'—','Students'],[known?sections:'—','Sections'],[2,'Standards · X & XII'],[team?.X??'—','Team X'],[team?.XII??'—','Team XII']]){const item=el('div',undefined,'summary-item'),text=el('div');text.append(el('strong',String(value)),el('small',label));item.append(text);box.append(item);}
 if(canBrowse()){const line=el('div',undefined,'summary-team-line');line.append(el('strong','Team members: '+team.total));for(const[key,label]of [['coopted','Co-opted']]){const cell=el('span',label+' '+team[key]);cell.dataset.teamCount=key;line.append(cell);}line.title='Shared faculty are counted once in the overall total.';box.append(line);}
}

function zoneCard(cl,sections,total,fn,section=''){const tile=button('',fn);tile.className=`zone-card ${cl==='X'?'class-x':'class-xii'}`;const top=el('div',undefined,'zone-top');top.append(el('span',section?'SECTION OVERVIEW':'CBSE BOARD ZONE','zone-label'),el('span','→','zone-arrow'));tile.append(top,el('strong',section?`${cl}-${section}`:`Class ${cl}`),el('p',section?`${total} students`:`${sections} sections · ${total} students`),el('span',section?'Open the student list and profiles':'Explore sections & student profiles','zone-description'));return tile;}

function showCompletedRemedial(parent){
 const signedIn=canBrowse(),plans=signedIn?(mission?.remedialPlans||{}):null;
 const teachers=signedIn?staff():{},students=signedIn?people():{};
 return renderCompletedRemedial(parent,values=>editable()
  ?staffAPI('completed-remedial-public',values):sharedAPI('completed-remedial-public',values),{
   plans,teacherPhoto:id=>teachers[id]?.photoData,
   teacherIdentity:id=>id?teacherIdentityIds(id,faculty,mission).sort()[0]:null,
   teacherName:id=>teachers[id]?.name,
   studentCard:key=>students[key]?personCard(key,students[key],true):null
  });
}
function personCard(key,s,privateView,examId='',profileContext={}){const card=button('',()=>go({class:s.classId,section:s.sectionId,student:key,...profileContext}));card.className='student-card';card.setAttribute('aria-label',s.name);const avatar=el('span',s.name.split(/\s+/).filter(Boolean).slice(0,2).map(v=>v[0]).join(''),'student-avatar');avatar.setAttribute('aria-hidden','true');if(privateView)markStudentPhoto(avatar,key,'avatar');const text=el('span',undefined,'student-card-copy');const meta=el('small',`Class ${s.classId}-${s.section} · Roll ${s.roll}${s.stream?' · '+s.stream:''}`);meta.id='student-meta-'+encodeURIComponent(key);card.setAttribute('aria-describedby',meta.id);text.append(el('strong',s.name),meta);if(privateView){const transfer=transferLabel(mission.studentTransfers?.[key]);if(transfer){const label=el('small',transfer,'band red');label.dataset.studentTransfer='true';text.append(label);}const progress=studentProgress(key,mission,draft,examId);text.append(badge(progress.academic));const appeared=progress.subjects.filter(s=>s.latest&&!s.latest.absent),score=appeared.reduce((n,s)=>n+s.latest.score,0),maximum=appeared.reduce((n,s)=>n+s.latest.maximum,0);if(maximum)text.append(el('small',`Latest appeared papers: ${percentage(score/maximum*100)} · ${appeared.length}/${progress.subjects.length} subjects`));for(const line of subjectCareLines(progress))text.append(el('small',line));card.classList.add('care-'+progress.academic);showAttendanceRemarks(text,key);}card.append(avatar,text,el('span','›','student-arrow'));return card;}
function renderSearch(r){const q=r.get('q')||'',cl=r.get('class')||'',sec=r.get('section')||'',p=panel(q?`Search results for “${q}”`:'All students'),filters=el('div',undefined,'result-filters'),classLabel=el('label','Class'),sectionLabel=el('label','Section'),classSelect=el('select'),sectionSelect=el('select');p.classList.add('search-results-panel');classSelect.setAttribute('aria-label','Search class');sectionSelect.setAttribute('aria-label','Search section');options(classSelect,[['','All classes'],['X','Class X'],['XII','Class XII']],cl);const sectionNames=new Map();for(const c of ['X','XII'].filter(c=>!cl||c===cl))for(const[,s]of classSections(c))sectionNames.set(s.name,s.name);options(sectionSelect,[['','All sections'],...Array.from(sectionNames).sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true}))],sec);classLabel.append(classSelect);sectionLabel.append(sectionSelect);filters.append(classLabel,sectionLabel);p.append(filters);const update=()=>go({q,...(classSelect.value?{class:classSelect.value}:{}),...(sectionSelect.value?{section:sectionSelect.value}:{})});classSelect.onchange=()=>{sectionSelect.value='';update();};sectionSelect.onchange=update;
 const found=entries(people()).filter(([key,s])=>{if(cl&&s.classId!==cl||sec&&s.section!==sec)return false;let text=`${s.name} ${s.roll} Class ${s.classId} Section ${s.section} ${s.stream}`;if(canBrowse()){const contact=mission.students?.[key];text+=` ${contact?.guardian||''} ${contact?.phones||''} ${contact?.location||''} ${studentProgress(key,mission,draft).academic}`;}return matches(text,q);});
 const scopeTotal=entries(people()).filter(([,s])=>(!cl||s.classId===cl)&&(!sec||s.section===sec)).length;const summary=el('p',`Showing ${outOf(found.length,scopeTotal)}`,'result-summary'),list=el('div',undefined,'student-cards');p.append(summary,list);for(const[key,s]of found)list.append(personCard(key,s,canBrowse()));
 if(!found.length){const empty=el('div',undefined,'mission-empty');empty.append(el('strong','No matching students'),el('span','Try a name, roll number, class or section. You can also clear the filters.'));list.append(empty);}
 if(canBrowse()&&q){const staffFound=entries(staff()).filter(([id,s])=>s.status==='active'&&teacherIdentityIds(id,faculty,mission)[0]===id&&(!cl||staffStandards(id).includes(cl))&&matches(`${s.name} ${s.designation||s.kind} ${s.subjects} ${s.teachingSections||''}`,q));if(staffFound.length){const panelStaff=panel('Faculty & support team'),cards=el('div',undefined,'student-cards');for(const[id,s]of staffFound){const card=button('',()=>go({staff:id}));card.className='student-card';const text=el('span',undefined,'student-card-copy');text.append(el('strong',s.name),el('small',`${s.designation||s.kind}${s.classId?' · Class '+s.classId:''}`));card.append(text,el('span','›','student-arrow'));cards.append(card);}panelStaff.append(cards);}
 summary.textContent=`${outOf(found.length,scopeTotal)} · ${staffFound.length} staff`;if(!found.length&&staffFound.length)list.hidden=true;}
}
// The header is a school-wide search. Result-page dropdowns apply explicit filters.
function searchRoute(query){return {q:query};}
$('mission-global-search').onsubmit=e=>{e.preventDefault();clearTimeout(searchTimer);$('mission-search-input').blur();go(searchRoute($('mission-search-input').value.trim()));requestAnimationFrame(scrollToResults);};
$('mission-search-input').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>go(searchRoute($('mission-search-input').value.trim())),180);};
$('mission-view-all').onclick=()=>{clearTimeout(searchTimer);$('mission-search-input').value='';go({q:''});requestAnimationFrame(scrollToResults);};
$('mission-manage').onclick=()=>{$('mission-tools').open=!$('mission-tools').open;if($('mission-tools').open)$('mission-tools').scrollIntoView({behavior:'smooth',block:'start'});};
for(const[id,tab]of [['manage-teachers','teachers'],['manage-tasks','tasks'],['manage-records','records'],['manage-timetable','timetable'],['manage-support','support'],['manage-exams','exams']])$(id).onclick=()=>go({tab});
$('mobile-mission-home').onclick=()=>go({});$('mobile-mission-x').onclick=()=>go({class:'X'});$('mobile-mission-xii').onclick=()=>go({class:'XII'});$('mobile-mission-search').onclick=()=>{go(searchRoute($('mission-search-input').value.trim()));$('mission-global-search').scrollIntoView({behavior:'smooth',block:'center'});$('mission-search-input').focus();};
setTimeout(()=>{if(!canBrowse()&&!curtainRequired){viewError='Student records are taking longer to connect. Your search is kept; retry loading below.';render();message(viewError,'error');}},12000);

loadSharedView(true);
connectMission();

function scrollToResults(){const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';if(!route().size)window.scrollTo({top:0,behavior});else $('mission-nav').scrollIntoView({behavior,block:'start'});}

function renderDetailFields(kind,values){let box=$('monitor-detail-fields');if(!box){box=el('fieldset');box.id='monitor-detail-fields';$('mission-fields').append(box);}box.replaceChildren();const fields=DETAIL_FIELDS[kind]||[];box.hidden=!fields.length;if(!fields.length)return;box.append(el('legend','Monitoring details'));for(const[key,label,type,choices]of fields){const wrap=el('label',label);let input;if(type==='select'){input=el('select');options(input,[['','Not recorded'],...choices.map(v=>[v,v.replaceAll('_',' ')])],values[key]||'');}else{input=el(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;input.value=values[key]??'';if(type==='number'){input.min=0;input.max=1000;input.step=1;}else input.maxLength=type==='textarea'?1500:300;}if(type==='select'&&key==='status'&&kind==='remedial')input.required=true;input.name='detail_'+key;wrap.append(input);box.append(wrap);}}
function readDetailFields(form,kind){const details={};for(const[key,,type]of DETAIL_FIELDS[kind]||[]){const value=form.get('detail_'+key);if(value===null||value==='')continue;details[key]=type==='number'?Number(value):String(value).trim();}return details;}
function renderMonitoringTiles(){const p=panel('Teaching & support monitoring');p.append(el('p',editable()?'Open a dedicated area, choose a teacher and review the complete support picture.':'Explore the monitoring areas. Private records and feeding open with authorised access.','muted'));const grid=el('div',undefined,'monitor-grid');for(const[id,area]of entries(MONITOR_AREAS)){const tile=button('',()=>go({tab:id}));tile.className='monitor-tile';tile.append(el('span',area.icon,'monitor-icon'),el('strong',area.title),el('small',area.description));grid.append(tile);}const timetable=button('',()=>go({tab:'timetable'}));timetable.className='monitor-tile';timetable.append(el('span','◷','monitor-icon'),el('strong','Break-time timetable'),el('small','Teacher, class, time and room—with clash checks.'));grid.append(timetable);p.append(grid);}
function renderMonitoringArea(tab){const area=MONITOR_AREAS[tab],p=panel(area.title);p.append(el('p',area.description,'muted'));const controls=el('div',undefined,'actions');
 if(tab==='teachers'){if(!editable()){renderTeacherDirectory();return;}controls.append(button('Record classroom observation',()=>editRecord(null,'','','observation'),true),button('Record other effort',()=>editRecord(null,'','','effort')),button('Break / remedial timetable',()=>go({tab:'timetable'})));p.append(controls);renderTeacherDirectory();return;}
 controls.append(button(tab==='remedial'?'Add remedial session':tab==='worksheets'?'Add worksheet / practice record':tab==='ct'?'Add CT / Co-CT review':tab==='counselling'?'Add counselling follow-up':tab==='prt'?'Add PRT support record':'Add weekly review',()=>editRecord(null,'','',area.kind),true),button('Assign follow-up task',()=>editTask(null,'','',area.kind)),button('Teacher directory',()=>go({tab:'teachers'})));p.append(controls);
 const filters=el('div',undefined,'filters'),staffLabel=el('label','Teacher / support member'),teacher=el('select'),classLabel=el('label','Class'),cl=el('select'),dateLabel=el('label','Records from'),from=el('input');teacher.setAttribute('aria-label','Monitoring teacher');cl.setAttribute('aria-label','Monitoring class');from.type='date';from.setAttribute('aria-label','Monitoring from date');options(teacher,[['','All staff'],...staffOptions().filter(([id])=>id)],'');options(cl,[['','Both standards'],['X','Class X'],['XII','Class XII']],'');staffLabel.append(teacher);classLabel.append(cl);dateLabel.append(from);filters.append(staffLabel,classLabel,dateLabel);p.append(filters);
 const content=el('div');$('mission-view').append(content);
 const draw=()=>{content.replaceChildren();const matchesScope=r=>{if(teacher.value&&r.staffId!==teacher.value)return false;const person=people()[r.studentKey],standard=person?.classId||r.sectionKey?.split(':')[0]||staff()[r.staffId]?.classId;return (!cl.value||standard===cl.value)&&(!from.value||r.date>=from.value);};const kinds=tab==='weekly'?['weekly','effort']:[area.kind];const rows=entries(mission.records).filter(([,r])=>kinds.includes(r.kind)&&matchesScope(r));const numbers=el('div',undefined,'stats');stats(numbers,[[rows.length,'Records'],[rows.filter(([,r])=>r.details?.status==='conducted'||r.details?.status==='checked'||r.details?.status==='reviewed').length,'Conducted / reviewed'],[rows.filter(([,r])=>r.details?.nextReview&&r.details.nextReview<today()).length,'Review dates passed']]);content.append(numbers);renderRecords(rows,tab==='remedial'?'Remedial session register':tab==='worksheets'?'Worksheet & practice register':'Monitoring register');const register=$('mission-view').lastElementChild;content.append(register);};teacher.onchange=draw;cl.onchange=draw;from.onchange=draw;draw();
 if(tab==='ct')renderClassTeacherWatch();
 if(tab==='counselling'||tab==='prt'){const members=panel(tab==='counselling'?'Counsellor team':'Primary support partners');members.append(button('Manage support-team members',()=>go({tab:'support'})));for(const[id,s]of entries(staff()).filter(([,s])=>s.kind===(tab==='counselling'?'counsellor':'prt')))members.append(button(s.name,()=>go({staff:id})));}
}
function renderTeacherDirectory(){
 const p=panel('Teachers zone · See my role / status');if(editable())p.append(button('Add / Edit Faculty',()=>go({tab:'faculty-editor'})));const key='directory:'+location.hash;if(!teacherViews.has(key))teacherViews.set(key,{});const state=teacherViews.get(key),roleLabel=el('label','See my role / status'),roleSelect=el('select');roleSelect.setAttribute('aria-label','See my role / status');roleSelect.onchange=()=>{if(roleSelect.value)go({staff:roleSelect.value,...(route().get('class')?{class:route().get('class')}:{})});};roleLabel.append(roleSelect);p.append(roleLabel);
 const filters=el('div',undefined,'filters'),search=el('input'),cl=el('select');search.type='search';search.placeholder='Find a teacher by name, subject or section';search.setAttribute('aria-label','Search teacher profiles');search.value=state.search||'';options(cl,[['','Both standards'],['X','Class X'],['XII','Class XII']],route().get('teacherClass')||route().get('class')||(route().has('stream')?'XII':''));cl.setAttribute('aria-label','Teacher directory class');filters.append(search,cl);p.append(filters);const teamSwitch=el('div',undefined,'actions teacher-team-switch');teamSwitch.append(button('View both X & XII teams',()=>go({zone:'teachers',tab:'teachers'})));p.append(teamSwitch);const streamHost=el('div'),cards=el('div',undefined,'student-cards');p.append(streamHost,cards);
 const draw=()=>{state.search=search.value;cards.replaceChildren();streamHost.replaceChildren();const selectedStream=cl.value==='XII'?sectionStream('XII','',route().get('stream')||''):'';if(cl.value==='XII')renderStreamTiles(streamHost,people(),{selected:selectedStream,onSelect:stream=>go({zone:'teachers',tab:'teachers',class:'XII',teacherClass:'XII',...(stream?{stream}:{})})});const servesStream=id=>{if(!selectedStream)return true;const duties=teacherResponsibilities(id,faculty,mission);if([...duties.ct,...duties.subjects].some(g=>g.classId==='XII'&&sectionStream('XII',draft.classes.XII.sections[g.sectionId]?.name)===selectedStream))return true;return teacherIdentityIds(id,faculty,mission).some(key=>{if(!key.startsWith('XII:'))return false;const t=staff()[key];return String(t?.teachingSections||'').split(/[,;]/).some(s=>sectionStream('XII',s.trim())===selectedStream);});};const teachers=entries(staff()).filter(([id,t])=>t.status==='active'&&servesStream(id)&&teacherIdentityIds(id,faculty,mission)[0]===id&&(!cl.value||staffStandards(id).includes(cl.value)));options(roleSelect,[['','Select your name'],...teachers.map(([id,t])=>[id,t.name])],'');for(const[id,t]of teachers.filter(([,t])=>matches(`${t.name} ${t.designation} ${t.subjects} ${t.teachingSections}`,search.value))){const card=button('',()=>go({staff:id,...(cl.value?{class:cl.value}:{})}));card.className='student-card';card.setAttribute('aria-label','Teacher profile: '+t.name);const text=el('span',undefined,'student-card-copy');text.append(el('strong',t.name),el('small',`${staffStandards(id).join(' / ')||'Support team'} · ${t.designation||supportRoleLabel(t.kind)} · ${t.subjects}`),el('small',`${entries(mission.reportRequests).filter(([rid,r])=>r.status!=='cancelled'&&requestProgress(rid,r,mission).some(t=>teacherIdentityIds(id,faculty,mission).includes(t.staffId)&&!t.reported)).length} pending student reports`));const assigned=supportClasses(mission,draft,id);if(assigned.length)text.append(el('small','Assigned: '+assigned.map(s=>s.classId+'-'+s.name).join(', ')));card.append(text,el('span','›','student-arrow'));cards.append(card);}};
 search.oninput=draw;cl.onchange=()=>go({zone:'teachers',tab:'teachers',class:cl.value,teacherClass:cl.value});draw();
}

function renderClassTeacherWatch(){const p=panel('Section CT / Co-CT watch'),body=table(p,['Section','Class teacher','Co-class teacher','Open CT actions','Last review','Review']);for(const[cl,c]of entries(faculty.classes))for(const[sid,s]of entries(draft.classes[cl]?.sections)){const roles=c.roles?.[sid]||{},row=el('tr');cell(row,`${cl}-${s.name}`);for(const field of ['classTeacher','coClassTeacher']){const id=roles[field]?`${cl}:${roles[field]}`:'';const td=cell(row,'');if(id&&staff()[id])td.append(button(staffName(id),()=>go({staff:id})));else td.textContent='Not assigned';}cell(row,entries(mission.tasks).filter(([,t])=>t.category==='class_teacher'&&t.sectionKey===`${cl}:${sid}`&&!['done','cancelled'].includes(t.status)).length);const reviews=entries(mission.records).map(([,r])=>r).filter(r=>r.kind==='class_teacher'&&r.sectionKey===`${cl}:${sid}`).sort((a,b)=>b.date.localeCompare(a.date));cell(row,reviews[0]?.date||'No review recorded');const actions=cell(row,'');for(const[field,label]of [['classTeacher','Review CT'],['coClassTeacher','Review Co-CT']])if(roles[field])actions.append(button(label,()=>editRecord(null,'',`${cl}:${roles[field]}`,'class_teacher',`${cl}:${sid}`)));body.append(row);}}

$('mission-import-student-photos').onclick=()=>{if(editable()&&!busy)$('mission-student-photo-file').click();};
$('mission-student-photo-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;
 try{if(file.size>8000000)throw Error('Photo CSV must be smaller than 8 MB.');const expected=mission.revision,rows=parseCSVRows((await file.text()).replace(/^\uFEFF/,'')),header=rows.shift()||[],result=importStudentPhotos(header,rows,mission,people());if(!editable()||mission.revision!==expected)throw Error('Data changed while reading photos. Please select the file again.');if(!result.matched)throw Error('No photos matched the final roster.');validateMission(result.next,draft,faculty);
  editor('Review private student photos',()=>{
   $('mission-fields').append(el('p',`${result.matched} of ${result.total} photos matched; ${result.changed} will change; ${result.issues.length} skipped.`),el('p','Photos appear only on private student profiles. Existing marks, attendance, contacts, meeting links and comments are retained.'));
   for(const[label,count]of entries(result.counts))$('mission-fields').append(el('p',`${label}: ${count} photos`));
   const preview=el('div',undefined,'student-photo-preview-grid');for(const r of result.matchedRows.slice(0,4)){const item=el('div'),img=el('img');img.src=r.photo.dataUrl;img.alt='Photo of '+r.name;item.append(img,el('small',`${r.classId}-${r.section} · ${r.name}`));preview.append(item);}$('mission-fields').append(preview);
   for(const issue of result.issues)$('mission-fields').append(el('p',issue));
  },()=>save(result.next,expected));
 }catch(error){message(error.message,'error');}
};

$('mission-import-vc').onclick=()=>{if(editable()&&!busy)$('mission-vc-file').click();};
$('mission-vc-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;
 try{
  if(file.size>5_000_000)throw Error('VC file must be smaller than 5 MB.');const expected=mission.revision,text=(await file.text()).replace(/^\uFEFF/,'');let result,summary;
  let pkg;if(/^\s*\{/.test(text))pkg=JSON.parse(text);
  else{const rows=parseCSVRows(text),header=rows.shift()||[];
   if(header[0]==='RecordType')pkg=parseVCSetupCSV(header,rows);
   else{if(header.join(',')!=='Class,Section,MeetingLink')throw Error('Use the prepared VC support CSV or Class VC upload CSV.');result=importClassMeetings(rows.map(r=>{if(r.length!==3)throw Error('Invalid Class VC row.');return Object.fromEntries(header.map((h,i)=>[h,r[i]]));}),mission,draft);summary=`${result.matched} Class VC links matched; ${result.changed} will change.`;}
  }
  if(pkg){result=importVCSetup(pkg,mission,draft,faculty);summary=`${result.added} support members added; ${result.updated} existing support members updated; ${result.assignments} subject support duties updated; ${result.teaching} missing subject-teacher assignments filled; ${result.emails} faculty email records updated. ${result.ignored} unrelated staff ignored.`;}
  if(!editable()||mission.revision!==expected)throw Error('Data changed while reading the file. Please select it again.');validateMission(result.next,draft,faculty);
  editor('Review VC setup',()=>{$('mission-fields').append(el('p',summary),el('p','Existing marks, attendance, student emails, individual Meet links, CT/Co-CT and saved subject assignments are retained. Source teaching rows fill only missing assignments after review. This save does not change Google Calendar.'));for(const row of pkg?.teachingRows||[])$('mission-fields').append(el('p',`${row.name} · ${row.classId}-${row.sections.join(', ')} · ${row.subjects.join(', ')}${row.temporary?' · Temporary coverage':''}`));for(const issue of result.issues||[])$('mission-fields').append(el('p',issue));},()=>save(result.next,expected));
 }catch(error){message(error.message,'error');}
};
$('mission-export-vc').onclick=()=>{
 if(!editable()||busy)return;try{const plan=calendarVCPlan(draft,faculty,mission);editor('Review Calendar VC update',()=>{
  $('mission-fields').append(el('p',`${plan.students.length} existing individual meetings · ${plan.students.filter(s=>s.readyForSync).length} complete guest lists eligible for sync · ${plan.issues.length} items to review. Class VC is paused.`),el('p',`School host: ${plan.hostEmail}. Faculty email source verification is retained. This export updates only existing individual events, preserves Meet links and sends no invitations. After reviewing the guest list, it removes non-listed guests. Incomplete student/team records are skipped. Restricted Meet admission and teacher co-hosts must be configured in the school account; Calendar guests alone do not secure entry or let every teacher start a meeting.`));
  if(plan.issues.length){const details=el('details');details.append(el('summary','Review missing assignments / email addresses'));for(const issue of plan.issues)details.append(el('p',issue));$('mission-fields').append(details);}
 },()=>{downloadPrivate('School_VC_Calendar_Update.txt',calendarVCScript(plan));message('Private Calendar script downloaded. Run vcPrepareUpdate in the school Google account.','success');return true;});}catch(error){message(error.message,'error');}
};

$('mission-import-basic').onclick=()=>{if(editable()&&!busy)$('mission-basic-file').click();};
$('mission-basic-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;
 try{
  if(file.size>5_000_000)throw Error('CSV must be smaller than 5 MB.');
  const expected=mission.revision,result=importBasicStudents(await file.text(),mission,draft);
  if(!editable()||mission.revision!==expected)throw Error('Data changed while reading the file. Please select it again.');
  if(!result.matched)throw Error('No students matched. Import the student roster first, then check class, section and names.');
  validateMission(result.next,draft,faculty);
  editor(result.meetingOnly?'Review student meeting links':result.emailOnly?'Review student emails only':'Review student basic-data import',()=>{
   $('mission-fields').append(el('p',`${result.matched} of ${result.total} rows matched; ${result.changed} profiles will change. ${result.issues.length} rows will be skipped.`));
   for(const[label,count]of entries(result.counts))$('mission-fields').append(el('p',`${label}: ${count} students`));
   $('mission-fields').append(el('p',result.meetingOnly?'Updates only matched students’ Google Meet links. Google controls meeting invitations and entry permissions.':result.emailOnly?'Updates only the matched student email fields privately. All other saved data stays unchanged.':'Updates gender, parent names, contact numbers and home addresses privately. Empty cells retain existing values. Marks, attendance, subjects and public information stay unchanged.'));
   if(result.issues.length){const details=el('details');details.append(el('summary','Review skipped rows'));for(const issue of result.issues)details.append(el('p',issue));$('mission-fields').append(details);}
  },async()=>{const saved=await save(result.next,expected);if(saved)message(`${result.meetingOnly?'Meeting links':result.emailOnly?'Emails':'Basic data'} saved privately for ${result.matched} students; ${result.issues.length} rows skipped.`,'success');return saved;});
 }catch(error){message(error.message,'error');}
};

$('mission-pin-template').onclick=()=>{if(!editable())return;const url=URL.createObjectURL(new Blob([pinTemplateCSV(staff())],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='Faculty_PIN_Template_Private.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('mission-import-pins').onclick=()=>{if(editable()&&!busy)$('mission-pin-file').click();};
$('mission-pin-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;
 try{
  if(file.size>64000)throw Error('PIN CSV must be smaller than 64 KB.');
  const rows=parsePINCSV(await file.text(),staff());if(!editable())return;
  editor('Review faculty PIN update',()=>{
   $('mission-fields').append(el('p',`${rows.length} staff PINs will be replaced by the CSV values. Staff not listed stay unchanged. Existing sessions for updated staff will stop working.`));
   const body=table($('mission-fields'),['Staff name','Class / role','Access']);for(const r of rows){const tr=el('tr');cell(tr,r.name);cell(tr,staff()[r.staffId].classId||staff()[r.staffId].kind);cell(tr,r.enabled?'Enabled':'Disabled');body.append(tr);}
   $('mission-fields').append(el('p','PINs are hidden in this review. Check the private CSV before saving.'));
  },async()=>{
   if(busy)return false;validatePINRows(rows,staff());busy=true;document.documentElement.dataset.portalBusy='true';$('mission-save').disabled=true;
   try{const result=await staffAPI('import-pins',{rows});if(!editable())return false;for(const r of rows)generatedPINs[r.staffId]=r.pin;Object.assign(pinAccess,result.access);renderPINSettings();$('mission-pin-message').textContent=`${result.updated} staff PINs updated in the database.`;message(`${result.updated} staff PINs updated privately.`,'success');return true;}
   finally{busy=false;document.documentElement.dataset.portalBusy='false';$('mission-save').disabled=false;}
  });
 }catch(error){$('mission-pin-message').textContent=error.message;}
};

$('mission-add-faculty-pin').onclick=()=>{$('mission-pins').close();go({tab:'faculty-editor',editFaculty:'new'});};
$('mission-faculty-editor').onclick=()=>go({tab:'faculty-editor'});

$('mission-show-pin-list').onclick=()=>{if(!editable())return;const visible=$('mission-show-pin-list').textContent==='Show PIN list';for(const input of $('mission-pin-body').querySelectorAll('input')){input.type=visible?'text':'password';input.nextElementSibling.textContent=visible?'Hide':'Show';}$('mission-show-pin-list').textContent=visible?'Hide PIN list':'Show PIN list';};

$('mission-academic-history').onclick=()=>go({tab:'academics'});
$('mission-import-academics').onclick=()=>{if(editable()&&!busy)$('mission-academic-file').click();};
$('mission-academic-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;try{if(file.size>10_000_000)throw Error('Academic package must be smaller than 10 MB.');reviewAcademicPackage(JSON.parse(await file.text()));}catch(error){message(error.message,'error');}
};
function renderStudentDiscussion(key,review={}){
 const host=review.parent||$('mission-view'),person=people()[key],subjectIds=String(review.subjects??route().get('subject')??'').split(',').filter(Boolean),scoped=panel('',host);scoped.id='student-conversations-section';renderConversationArea(scoped,conversationContext({kind:'student',classId:person.classId,sectionId:person.sectionId,subjectId:subjectIds.length===1?subjectIds[0]:'',teacherId:review.teacherId||route().get('reviewStaff')||'',studentKeys:[key]}),conversationUI());const earlier=el('details',undefined,'panel earlier-conversations');earlier.open=!!(review.request||route().get('request')||route().get('comment'));earlier.append(el('summary','Earlier student remarks & report requests'));const box=el('div');earlier.append(box);host.append(earlier);renderProgressDiscussion(box,{historyOnly:true,openConversation:id=>{const t=conversationThreads(mission,draft,faculty).find(t=>t.messages.some(r=>r.id===id));if(t)go({tab:'conversations',thread:t.id});},person:people()[key],subjectScope:String(review.subjects??route().get('subject')??'').split(',').filter(Boolean),reviewTeacher:review.teacherId||route().get('reviewStaff')||'',teacherScopeIds:(review.teacherId||route().get('reviewStaff'))?teacherIdentityIds(review.teacherId||route().get('reviewStaff'),faculty,mission):[],mission,faculty,staff:staff(),principal:!!editable(),onPrincipalLogin:signInPrincipalHere,pinStaff:pinDirectory,onPrincipal:values=>savePrincipalDiscussion(key,values),onStaff:submitPINUpdate,onTeacher:openTeacherProfile,replyRequest:review.request||route().get('request'),replyTarget:review.target||route().get('target'),onCancelRequest:async id=>{const next=clone(mission),expected=mission.revision;next.reportRequests[id].status='cancelled';for(const task of Object.values(next.tasks||{}))if(task.requestId===id&&task.status!=='done')task.status='cancelled';await save(next,expected);}});
 if(!review.restore&&(review.request||route().get('comment')||route().get('request')))requestAnimationFrame(()=>box.scrollIntoView({block:'start'}));
}
async function savePrincipalDiscussion(key,values){
 const next=clone(mission),expected=mission.revision,sourcePerson=people()[key],person=values.subjectScope?.length?{...sourcePerson,subjects:Object.fromEntries(values.subjectScope.filter(id=>sourcePerson.subjects?.[id]).map(id=>[id,true]))}:sourcePerson,id=uid('record');next.allocations||={};for(const[sid,staffId]of Object.entries(values.allocations||{}))if(staffId)next.allocations[`${person.classId}_${person.sectionId}_${sid}`]={classId:person.classId,sectionId:person.sectionId,subjectId:sid,staffId};
 const replyToRecord=String(values.replyToRecord||'');if(replyToRecord){const r=mission.records?.[replyToRecord];if(!r||r.studentKey!==key||r.visibility!=='general')throw Error('This progress remark is unavailable for reply.');}
 next.records||={};next.records[id]={kind:'faculty_comment',date:today(),studentKey:key,staffId:'',sectionKey:'',replyToRecord,subjectId:values.subjectId||'',notes:values.notes,outcome:'',visibility:'general',authorId:'principal',authorName:'Principal',authorRole:'principal',updatedAt:Date.now()};
 if(values.mode){const targets=requestTargets(values.mode,person,faculty,next,staff(),values.staffId),requestId=uid('request');if(!values.due)throw Error('Choose the report due date.');next.reportRequests||={};next.reportRequests[requestId]={studentKey:key,notes:values.notes,due:values.due,createdAt:Date.now(),createdBy:'principal',status:'open',targets};next.records[id].requestId=requestId;next.tasks||={};for(const[targetId,t]of Object.entries(targets)){if(!t.staffId)continue;const taskId=uid('task');next.tasks[taskId]={title:values.notes.slice(0,200),studentKey:key,staffId:t.staffId,sectionKey:'',category:'faculty_comment',due:values.due,status:'open',outcome:'',requestId,requestTargetId:targetId,updatedAt:Date.now()};}}
 await save(next,expected);
}

function reviewAcademicPackage(pkg,replaceExisting=false){
 if(!editable())return;const expected=mission.revision,result=importAcademicHistory(pkg,mission,draft,{replaceExisting});validateMission(result.next,draft,faculty);
 if(!result.added&&!result.updated){message(`${result.skipped} existing results skipped. No new exam results found; nothing was changed.`,'success');return;}
 editor('Review academic history import',()=>{
  $('mission-fields').append(el('p',`${result.added} new results; ${result.skipped} existing results skipped; ${result.updated} corrections will replace existing imported results. ${result.absent} new AB records.`));
  for(const section of result.summary)$('mission-fields').append(el('p',`${section.section}: ${section.students} students · ${section.results} new/updated subject results`));
  $('mission-fields').append(el('p','Existing results are kept by default. Only new result identities are added. Cumulative workbook attendance stays separate from daily attendance.'));
 },async()=>{const saved=await save(result.next,expected);if(saved){go({tab:'academics'});message('Academic history saved privately. Existing exam results were retained unless corrections were explicitly selected.','success');}return saved;});
}
$('mission-import-excel').onclick=()=>{if(editable()&&!busy)$('mission-excel-file').click();};
$('mission-excel-file').onchange=async event=>{
 const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;const token=generation;
 try{message('Reading Samagam Excel privately on this device…');const {grid,meta}=await readSamagamExcel(file);if(!editable()||token!==generation)return;
  editor(`Samagam Excel · ${meta.classId}-${meta.section}`,()=>{
   $('mission-fields').append(el('p',`${meta.blocks.length} exams found. Check the exam months and suggested marking rules. Unselected subjects are excluded; missing marks in selected subjects are AB.`));
   for(const block of meta.blocks)field('exam_period_'+block.index,block.name,block.period,{type:'month',required:true});
   const maxima=[...new Set(meta.blocks.flatMap(b=>b.columns.map(c=>c.maximum)))];for(const maximum of maxima){field('critical_'+maximum,`Out of ${maximum}: Critical below`,Math.min(10,maximum*.25),{type:'number',required:true,min:0,maximum,step:'0.01'});field('pass_'+maximum,`Out of ${maximum}: Pass from`,maximum===40?13:Math.round(maximum*.33),{type:'number',required:true,min:0,maximum,step:'0.01'});field('secure_'+maximum,`Out of ${maximum}: Secure pass from`,Math.ceil(maximum*.45),{type:'number',required:true,min:0,maximum,step:'0.01'});}
   const label=el('label'),check=el('input');check.type='checkbox';check.name='replaceExisting';label.append(check,document.createTextNode('Correction mode: replace existing imported results too (leave unchecked for new exams only)'));$('mission-fields').append(label);
  },form=>{
   const periods={},rules={};for(const block of meta.blocks)periods[block.index]=String(form.get('exam_period_'+block.index));for(const maximum of new Set(meta.blocks.flatMap(b=>b.columns.map(c=>c.maximum))))rules[maximum]={criticalBelow:Number(form.get('critical_'+maximum)),passFrom:Number(form.get('pass_'+maximum)),secureFrom:Number(form.get('secure_'+maximum))};
   const pkg=parseSamagamGrid(grid,draft,{periods,rules}),replaceExisting=form.get('replaceExisting')==='on';importAcademicHistory(pkg,mission,draft,{replaceExisting});setTimeout(()=>{try{reviewAcademicPackage(pkg,replaceExisting);}catch(error){message(error.message,'error');}},0);return true;
  });
 }catch(error){message(error.message||'The Excel file could not be read.','error');}
};

async function sharedAPI(action,values={}){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);try{const response=await fetch('/api/staff-access',{method:'POST',credentials:'same-origin',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})});let body;try{body=await response.json();}catch{throw Error('Staff viewing service is unavailable. Try loading again.');}if(!response.ok){const e=Error(body.error||'The request failed.');e.status=response.status;e.curtainRequired=body.curtainRequired;throw e;}return body;}catch(e){if(e.name==='AbortError')throw Error('Loading student records timed out. Check your connection and retry.');throw e;}finally{clearTimeout(timer);}}
async function loadPINDirectory(){try{pinDirectory=(await sharedAPI('directory')).staff||[];}catch{}}
async function loadSharedView(force=false){
 if(principal)return;if(viewLoading){if(force)viewReloadPending=true;return;}if(!force&&(busy||document.querySelector('dialog[open]')||document.querySelector('form[data-portal-dirty="true"]')&&!document.querySelector('[data-remedial-workspace]')))return;viewLoading=true;lastSharedViewCheck=Date.now();viewError='';const token=generation;if(!canBrowse()&&!curtainRequired)render();
 try{if(viewer&&!force){const version=await sharedAPI('view-version');if(JSON.stringify(version.versions)===viewVersions)return;}const data=await sharedAPI('view-data');if(principal||token!==generation)return;draft=data.draft||emptyDraft();faculty=data.faculty||emptyFaculty();mission=data.mission||emptyMission();if(data.markRows)mission.marks=unpackViewingMarks(data.markRows);pinDirectory=data.pinStaff||[];viewVersions=JSON.stringify(data.versions);viewer=true;curtainRequired=false;viewError='';render();message('Staff view · browse freely. Personal PIN only when submitting a remark or update.','success');}
 catch(error){if(principal||token!==generation)return;if(error.status===401){viewer=false;draft=null;faculty=null;mission=null;curtainRequired=true;viewError='';render(true);}else{viewError=error.message||'Student records could not load.';render();message(viewError,'error');}}finally{viewLoading=false;if(!principal&&(viewReloadPending||token!==generation)){viewReloadPending=false;queueMicrotask(()=>loadSharedView(true));}}
}
async function reloadPrincipalRoster(){const token=generation;let timer;try{const values=await Promise.race([Promise.all(['cbse/draft','cbse/facultyDraft','cbse/mission'].map(path=>api.get(api.ref(db,path)))),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Student records are not connecting yet. Check the network and retry.')),15000);})]);if(token!==generation||!principal)return;draft=values[0].val()||emptyDraft();faculty=values[1].val()||emptyFaculty();mission=values[2].val()||emptyMission();render();}catch(e){if(token===generation&&principal)throw e;}finally{clearTimeout(timer);}}
function renderRosterConnection(view,tab,query){view.setAttribute('aria-busy',String(!viewError));const p=panel(viewError?'Student records could not load':tab==='mcq'?'MCQs महाअभियान':'Loading student records…');p.dataset.rosterConnection='true';if(tab==='mcq')p.dataset.mcqLoading='true';const status=el('p',viewError||'Connecting to your saved school access. Student results will appear automatically.');status.setAttribute('role',viewError?'alert':'status');p.append(status);if(query)p.append(el('p','Your search “'+query+'” is kept and will run when the records load.','muted'));const retry=button('Retry loading students',async()=>{retry.disabled=true;viewError='';try{if(principal&&api){await reloadPrincipalRoster();}else await loadSharedView(true);}catch(e){viewError=e.message;render();}finally{retry.disabled=false;}});p.append(retry);}
function renderCurtain(){const p=panel('Staff viewing · first visit only');p.append(el('p','Enter the shared staff password once on this browser. After that, browse students and teachers freely. A personal PIN is asked only when submitting a remark or update.'));const form=el('form'),label=el('label','Staff viewing password'),password=el('input'),error=el('p',undefined,'notice error'),submit=el('button','Open staff view','primary');password.type='password';password.name='staff-curtain-password';password.autocomplete='current-password';password.required=true;label.append(password);error.hidden=true;form.append(label,error,submit);form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await sharedAPI('view-login',{password:password.value});password.value='';await loadSharedView(true);}catch(e){password.value='';error.textContent=e.message;error.hidden=false;}finally{submit.disabled=false;}};p.append(form);}
async function submitPINUpdate(values){if(busy)throw Error('Wait for the current save.');const token=generation;busy=true;document.documentElement.dataset.portalBusy='true';try{const confirmed=await sharedAPI('pin-submit',values);if(token!==generation)throw Error('Your session changed. Reload to check whether the update was saved.');if(values.operation==='update-contact'){if(confirmed?.ok!==true)throw Error('The server did not confirm the contact update. Check the student before trying again.');if(mission){mission.students||={};mission.students[values.studentKey]={...mission.students[values.studentKey],...values.contact,...confirmed.contact};if(confirmed.revision!==undefined)mission.students[values.studentKey].revision=confirmed.revision;}render(true);message('Contact details saved successfully with your verified staff identity.','success');return {ok:true};}await loadSharedView(true);message('Saved with your verified staff identity.','success');const target=values.operation==='teacher-comment'?'teacher-remarks-section':values.operation==='update-contact'?'student-contact-section':'student-remarks-section';requestAnimationFrame(()=>document.getElementById(target)?.scrollIntoView({block:'start'}));}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}
$('mission-view-exit').onclick=async()=>{remedialBoardRefresh=null;clearMCQSelectionDrafts();await sharedAPI('view-logout');for(const dialog of document.querySelectorAll('dialog[data-contact-editor],dialog[data-mcq-crop],dialog[data-mcq-answer-key]'))dialog.close();generation++;teacherViews.clear();academicViews.clear();viewer=false;draft=null;faculty=null;mission=null;curtainRequired=true;render(true);};
function refreshSharedViewInBackground(){
 if(document.visibilityState==='visible'&&!curtainRequired&&!principal&&Date.now()-lastSharedViewCheck>=55000)loadSharedView(!viewer);
}
setInterval(refreshSharedViewInBackground,60000);
document.addEventListener('visibilitychange',refreshSharedViewInBackground);

let attendanceReading=false;
$('mission-import-attendance').onclick=()=>{if(editable()&&!busy)$('mission-attendance-files').click();};
$('mission-attendance-files').onchange=async event=>{
 const files=[...event.target.files];event.target.value='';if(!files.length||!editable()||busy||attendanceReading)return;const token=generation,expected=mission.revision;attendanceReading=true;$('mission-import-attendance').disabled=true;document.documentElement.dataset.portalBusy='true';
 try{if(files.length>30)throw Error('Choose at most 30 register files.');message('Reading attendance registers privately…');const records=[];for(const file of files){if(file.size>15_000_000)throw Error('Each attendance file must be smaller than 15 MB.');if(file.name.toLowerCase().endsWith('.pdf'))records.push(...await readAttendancePDF(file));else{const pkg=JSON.parse((await file.text()).replace(/^\uFEFF/,''));if(pkg.format!=='mission-attendance-register-v1')throw Error('Choose register PDFs or a prepared attendance package.');records.push(...pkg.records);}}if(!editable()||token!==generation)return;
  const result=importAttendanceRegisters({format:'mission-attendance-register-v1',records},mission,draft);if(!result.added&&!result.updated){message(`No attendance changes. ${result.skipped} records already saved; ${result.extras.length} extra names not added.`,'success');return;}
  validateMission(result.next,draft,faculty);editor('Review attendance register import',()=>{
   $('mission-fields').append(el('p',`${result.matched} roster students matched · ${result.added} new · ${result.updated} updated · ${result.duplicates} duplicate rows ignored.`));for(const[label,n]of entries(result.coverage))$('mission-fields').append(el('p',`${label}: ${n} students`));
   $('mission-fields').append(el('p',`${result.missing.length} roster students have no record in these files. ${result.extras.length} extra names are excluded; TC is not assumed. Verified coverage through ${result.asOf}: ${result.covered}/${result.covered+result.missingLatest.length}. The final roster is retained.`));
   if(result.extras.length||result.issues.length){const skipped=el('details');skipped.append(el('summary','Unmatched register names'));for(const r of [...result.extras,...result.issues])skipped.append(el('p',`${r.classId}-${r.section} · ${r.name} · ${r.reason}`));$('mission-fields').append(skipped);}
  },async()=>{const saved=await save(result.next,expected);if(saved)message(`Attendance saved for ${result.matched} matched students. Verified coverage through ${result.asOf}: ${result.covered}/${result.covered+result.missingLatest.length} students.`,'success');return saved;});
 }catch(e){message(e.message||'Attendance register could not be read.','error');}finally{attendanceReading=false;$('mission-import-attendance').disabled=false;document.documentElement.dataset.portalBusy=busy?'true':'false';}
};

showFacultyPortrait($('mission-view'),()=>canBrowse()?staff():{});

observeStudentPhotos($('mission-view'),()=>({enabled:!!canBrowse(),revision:mission?.revision||0,local:principal?(mission?.studentPhotos||{}):null,fetch:keys=>sharedAPI('view-student-photos',{studentKeys:keys})}));

$('mission-import-staff-contacts').onclick=()=>{if(editable()&&!busy)$('mission-staff-contact-file').click();};
$('mission-staff-contact-file').onchange=async event=>{const file=event.target.files[0];event.target.value='';if(!file||!editable()||busy)return;try{const parsed=parseCSVRows((await file.text()).replace(/^\uFEFF/,'')),header=parsed.shift()||[],result=importStaffContacts(header,parsed,mission,staff());editor('Review staff contact import',()=>{$('mission-fields').append(el('p',`${result.total} matched staff contacts · ${result.changed} updates. Numbers remain in the private staff workspace.`));if(result.unmatched?.length)$('mission-fields').append(el('p','Could not match: '+result.unmatched.join(', ')));},()=>save(result.next,editorRevision),'Apply all matched contacts');}catch(error){message(error.message,'error');}};

function conversationContext(value){return validateConversationContext(value,draft,faculty,mission);}
function conversationUI(){const key='conversation-dashboard:'+(editable()?'principal':'staff');if(!teacherViews.has(key))teacherViews.set(key,{});return {dashboardState:teacherViews.get(key),mission,draft,faculty,staff:staff(),people:people(),principal:!!editable(),submit:conversationAction,dashboard:()=>go({tab:'conversations'}),open:async t=>{if(editable()&&t.progress.newFeedback)await conversationAction({operation:'read',threadId:t.id,through:t.lastSequence});go({tab:'conversations',thread:t.id});},openId:id=>go({tab:'conversations',thread:id}),student:(key,subject,teacher)=>go({student:key,...(subject?{subject}:{}),...(teacher?{reviewStaff:teacher}:{})}),teacher:id=>go({staff:id}),classArea:(cl,sid)=>go({zone:'students',class:cl,section:sid})};}
async function conversationAction(values){if(!canBrowse()||busy)throw Error('Wait for the current save.');const token=generation;busy=true;document.documentElement.dataset.portalBusy='true';try{let result;if(editable()){result=await staffAPI('conversation-principal',values);const latest=await api.get(api.ref(db,'cbse/mission'));if(token===generation){mission=latest.val()||emptyMission();render(true);}}else{result=await sharedAPI('pin-submit',{...values,operation:values.operation==='start'?'conversation-start':'conversation-reply'});await loadSharedView(true);}message('Conversation updated.','success');return result;}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}

async function submitMCQ(operation,values){if(!canBrowse()||busy)throw Error('Open staff view and wait for the current save.');const token=generation;busy=true;document.documentElement.dataset.portalBusy='true';try{const headers={'Content-Type':'application/json'};if(editable())headers.Authorization='Bearer '+await user.getIdToken();const response=await fetch('/api/staff-access',{method:'POST',credentials:'same-origin',headers,body:JSON.stringify({action:editable()?'mcq-principal':'pin-submit',operation,...values})});const result=await readStaffResponse(response);if(result?.ok!==true)throw Error('The MCQ save was not confirmed. Reload the bank before trying again.');if(token!==generation)throw Error('Your session changed. Reload to check the saved record.');if(operation==='mcq-evaluate'&&!editable())await loadSharedView(true);return result;}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}


$('mission-vc-fix').onclick=()=>{if(editable())downloadPrivate('VCResumeFix.gs',calendarVCRepairScript());};

function newsContext(){return {staff:staff(),principal:!!editable(),read:values=>editable()?staffAPI('news-read',values):sharedAPI('news-read',values),submit:submitTeamNews,open:(id='',compose=false)=>go({tab:'news',...(id?{news:id}:{}),...(compose?{compose:'1'}:{})})};}
async function submitTeamNews(operation,values){if(!canBrowse()||busy)throw Error('Open staff view and wait for the current save.');const token=generation;busy=true;document.documentElement.dataset.portalBusy='true';try{const result=editable()?await staffAPI('news-principal',{...values,operation}):await sharedAPI('pin-submit',{...values,operation});if(result?.ok!==true)throw Error('News was not confirmed. Retry the same form.');if(token!==generation)throw Error('Your session changed. Open News again to check the saved item.');return result;}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}

async function submitExamAttendance(values){
 if(values.gate===true&&values.exam==='preboard2'){
  if(!canBrowse())throw Error('Open staff view to mark gate attendance.');
  const version=generation;
  const result=editable()?await staffAPI('exam-attendance-principal',values):await sharedAPI('pb2-gate-save',values);
  if(version!==generation)throw Error('Your session changed. Reopen attendance to check the saved status.');
  return result;
 }
 if(!canBrowse()||busy)throw Error('Wait for the current save.');const version=generation;busy=true;document.documentElement.dataset.portalBusy='true';try{const result=editable()?await staffAPI('exam-attendance-principal',values):values.exam==='winter'?await sharedAPI('winter-attendance-save',values):await sharedAPI('pin-submit',{...values,operation:'exam-attendance-save'});if(version!==generation)throw Error('Your session changed. Reopen attendance to check the saved status.');return result;}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}

const compactCreditReads=createReadCoalescer();
function readContributionCredits(values={}){const load=()=>editable()?staffAPI('credits-read',values):sharedAPI('credits-read',values);return values.compact?compactCreditReads(generation+'|'+!!editable(),load):load();}
async function submitContributionCredit(mode,values){if(!canBrowse()||busy)throw Error('Open staff view and wait for the current save.');const version=generation;busy=true;document.documentElement.dataset.portalBusy='true';try{const result=mode==='review'?await staffAPI('credits-principal',values):await sharedAPI('pin-submit',{...values,operation:'credit-claim',claimOperation:values.claimOperation||'submit'});if(result?.ok!==true)throw Error('Contribution credit save was not confirmed. Retry the same form.');if(version!==generation)throw Error('Your session changed. Reopen credit to check the saved status.');principalNotificationPanel?.refresh();return result;}finally{busy=false;document.documentElement.dataset.portalBusy='false';}}
