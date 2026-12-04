import test from 'node:test';
import assert from 'node:assert/strict';
import {focusRole,ownAgenda,attendancePayload,attendanceProgress} from '../src/touch-workspace.js';

test('學生、社團教師簡化介面，複合行政或導師角色保留完整工作區',()=>{
 assert.equal(focusRole({roles:['stu']}),'student');
 assert.equal(focusRole({roles:['clubtr']}),'instructor');
 assert.equal(focusRole({roles:['clubtr','hrtr']}),'office');
 assert.equal(focusRole({roles:['admin']}),'office');
});
test('個人課表只包含生效錄取且未停課的節次',()=>{
 const sessions=[{id:'a',club_id:'c',starts_at:'2026-12-04T08:00:00Z'},{id:'b',club_id:'other',starts_at:'2026-12-04T08:00:00Z'},{id:'c',club_id:'c',status:'cancelled',starts_at:'2026-12-04T09:00:00Z'}];
 assert.deepEqual(ownAgenda(sessions,[{club_id:'c',student_id:'s',status:'enrolled',start_date:'2026-12-01'}],'s').map(s=>s.id),['a']);
});
test('點名阻擋未確認、撤假後重新點名；核准假單由後端帶入',()=>{
 const roster=[{id:'a'},{id:'b'},{id:'c'}],approved=new Set(['c']);
 assert.deepEqual(attendanceProgress(roster,{a:'present',b:'leave'},approved),{present:1,absent:0,late:0,leave:1,unmarked:1});
 assert.throws(()=>attendancePayload(roster,{a:'present'},approved),/未點名/);
 assert.deepEqual(attendancePayload(roster,{a:'present',b:'late'},approved),{a:'present',b:'late',c:'present'});
});
