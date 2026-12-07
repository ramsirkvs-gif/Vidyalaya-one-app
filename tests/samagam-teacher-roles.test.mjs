import test from 'node:test';
import assert from 'node:assert/strict';
import {PRIMARY_ROSTER} from '../cbse-primary-roster.js';
import {SECONDARY_ROSTER} from '../cbse-roll-call-roster.js';
import {linkSamagamRoles} from '../cbse-samagam-teacher-roles.js';
import {resolvedFaculty,emptyFaculty} from '../cbse-faculty-model.js';
import {objectionRoster} from '../cbse-roll-objection-targets.js';

test('the 51 Samagam sections link both roles to known staff identities',()=>{
 const people=[...PRIMARY_ROSTER.map(p=>({...p,wing:'primary'})),
  ...SECONDARY_ROSTER.map(([name,designation])=>({name,designation,wing:'secondary'})),{name:'Bengia Yapi',designation:'PRT',wing:'primary'}];
 const staff=Object.fromEntries(people.map((person,i)=>[String(i),{...person,status:'active'}]));
 const rows=linkSamagamRoles(staff);
 assert.equal(rows.length,51);
 assert.ok(rows.every(({ct,coCT})=>ct.length===1&&coCT.length===1&&ct[0]!==coCT[0]));
 const primary=objectionRoster(staff,'primary');
 assert.ok(primary.find(p=>p.name.includes('Chettry')).roles.some(role=>role.join(' ')==='BV3 A CT'));
});

test('Mission and Roll Call use the updated XII B co-teacher over an older saved role',()=>{
 const faculty=emptyFaculty(),area=faculty.classes.XII;
 area.teachers={lead:{name:'Mrs. Pragnya Priyambada'},co:{name:'Mr. Sushil Kumar'},old:{name:'Mr. Lenjing Gete'}};
 for(const teacher of Object.values(area.teachers))Object.assign(teacher,{designation:'PGT',status:'active',wing:'secondary'});
 area.roles={b:{classTeacher:'lead',coClassTeacher:'old'}};
 const classes={XII:{sections:{b:{name:'B'}}}};
 const effective=resolvedFaculty(faculty,classes);
 assert.equal(effective.classes.XII.roles.b.coClassTeacher,'co');
 assert.equal(faculty.classes.XII.roles.b.coClassTeacher,'old');
 const roster=objectionRoster(area.teachers,'secondary',null,{'XII B':{ct:'lead',coCT:'old'}});
 assert.ok(roster.find(p=>p.id==='co').roles.some(role=>role.join(' ')==='XII B Co-CT'));
 assert.ok(!roster.find(p=>p.id==='old').roles.some(role=>role.join(' ')==='XII B Co-CT'));
});
