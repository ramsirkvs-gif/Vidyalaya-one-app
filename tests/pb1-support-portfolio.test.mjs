import test from 'node:test';
import assert from 'node:assert/strict';
import {portfolioCases} from '../_server/pb1-support-portfolio.js';
import {PB1_SAMAGAM_SOURCE} from '../cbse-academic-exam-kind.js';

test('Task 5 includes failed results from final Samagam papers in the HQ return',()=>{
 const paper={classId:'X',section:'A',paperName:'English',subjectId:'184',approvedAt:1};
 const result={scope:0,key:'X:a:one',current:{importSource:PB1_SAMAGAM_SOURCE,percentage:30,failed:true}};
 const report={scopes:[paper],rows:[result,{...result,current:{...result.current,failed:false}}]};
 assert.deepEqual(portfolioCases(report).map(entry=>entry.row),[result]);
});
