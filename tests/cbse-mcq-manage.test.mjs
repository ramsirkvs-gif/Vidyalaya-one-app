import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyDraft} from '../cbse-model.js';
import {contributeMCQ,changeMCQQuestion,createMCQPaper,publicMCQBank,importMCQCSV} from '../cbse-mcq-model.js';
const actor={id:'X:one',name:'Original'},other={id:'XII:two',name:'Another member'};
function fixture(){const d=emptyDraft();d.classes.X.sections.a.subjects.english={name:'English'};const r=contributeMCQ({}, {subjectId:'english',topic:'Original',requestId:'original_request',verified:true,single:true,questions:[{verbatim:true,stem:'Original question\nA) 1 B) 2 C) 3 D) 4',answer:'A'}]},actor,d,1);return {d,bank:r.next,id:r.questionIds[0]};}
const edit=id=>({operation:'mcq-question-edit',questionId:id,expectedRevision:0,topic:'Corrected',question:{verbatim:true,stem:'Corrected question\nA) 1 B) 2 C) 3 D) 4',answer:'B'},requestId:'correction_request'});
test('another member can correct with history; existing papers stay frozen and public keys private',()=>{const {bank,id}=fixture(),paper=createMCQPaper(bank,{requestId:'original_paper',questionIds:[id]},actor,2),input=edit(id),r=changeMCQQuestion(paper.next,input,other,3);assert.equal(r.next.questions[id].answer,'B');assert.equal(r.next.questions[id].contributorId,actor.id);assert.equal(r.next.questions[id].updatedBy,other.id);assert.equal(r.next.questionAudit[id]['1'].previous.answer,'A');assert.equal(r.next.papers[paper.paperId].questions[0].answer,'A');const view=publicMCQBank(r.next);assert.equal(view.questions[0].editRevision,1);assert.equal(view.questions[0].answer,undefined);assert.equal(view.questionAudit,undefined);assert.deepEqual(changeMCQQuestion(r.next,input,other,4).next,r.next);assert.throws(()=>changeMCQQuestion(r.next,{...input,requestId:'stale_request'},actor,4),/Another person/);assert.throws(()=>changeMCQQuestion(r.next,{...input,question:{...input.question,answer:'C'}},other,4),/changed since/);assert.equal(bank.questions[id].answer,'A');});
test('delete removes bank/topic/batch choices, keeps papers and IDs, rejects edits and new papers',()=>{const {bank,id,d}=fixture(),paper=createMCQPaper(bank,{requestId:'original_paper',questionIds:[id]},actor,2),input={operation:'mcq-question-delete',questionId:id,expectedRevision:0,requestId:'delete_request'},r=changeMCQQuestion(paper.next,input,other,3),view=publicMCQBank(r.next,{paperId:paper.paperId});assert.equal(view.total,0);assert.deepEqual(view.batches,[]);assert.deepEqual(view.topics,[]);assert.equal(view.paper.questions.length,1);assert.equal(r.next.questions[id].deleted,true);assert.equal(r.next.questionAudit[id]['1'].changedBy,other.id);assert.deepEqual(changeMCQQuestion(r.next,input,other,4).next,r.next);assert.throws(()=>createMCQPaper(r.next,{requestId:'deleted_paper',questionIds:[id]},actor,4),/no longer/);assert.throws(()=>changeMCQQuestion(r.next,{...edit(id),expectedRevision:1},other,4),/deleted/);const imported=importMCQCSV(r.next,{subjectId:'english',verified:true,requestId:'after_deletion_csv',csvText:'Subject,Topic,Question,CorrectAnswer\nEnglish,Original,"Original question\nA) 1 B) 2 C) 3 D) 4",A'},actor,d,5);assert.equal(imported.addedCount,1);assert.deepEqual(imported.questionIds,['QE002']);});
test('bad content, wrong class, missing revisions and reused requests cannot change the bank',()=>{const {bank,id}=fixture(),before=structuredClone(bank);for(const input of [{...edit(id),classId:'XII'},{...edit(id),expectedRevision:undefined},{...edit(id),question:{verbatim:true,stem:'',answer:'A'}},{...edit(id),questionId:'__proto__'}])assert.throws(()=>changeMCQQuestion(bank,input,other,2));assert.deepEqual(bank,before);});

test('dated contribution preview tolerates older questions without timestamps',async()=>{
 const {previewMCQContributions}=await import('../cbse-mcq-model.js');
 const base={classId:'X',subjectId:'social',contributorId:'principal'};
 const questions={
  legacy:{...base,id:'legacy',createdAt:'invalid'},
  prior:{...base,id:'prior',createdAt:Date.parse('2026-11-30T18:29:59Z')},
  later:{...base,id:'later',createdAt:Date.parse('2026-11-30T18:30:00Z')}
 };
 assert.deepEqual(previewMCQContributions({questions},{...base,contributionDate:'2026-11-30'}).questions.map(row=>row.id),['prior']);
 assert.deepEqual(previewMCQContributions({questions},{...base,contributionDate:'2026-12-01'}).questions.map(row=>row.id),['later']);
});
