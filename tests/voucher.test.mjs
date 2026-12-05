import test from 'node:test';
import assert from 'node:assert/strict';
import {clubForms,courseForms,reportDocument,formWorkbook} from '../src/voucher.mjs';
const snapshot={club:{name:'測試足球',plan_name:'測試計畫',kind:'社團'},start_date:'2026-12-01',end_date:'2026-12-04',total:800,units:2,teachers:[{teacher_id:'fake',name:'測試老師',units:2,rate:400,amount:800}],rows:[{teacher_id:'fake',rate:400,units:2,starts_at:'2026-12-04T07:00:00Z',ends_at:'2026-12-04T08:20:00Z',summary:'<script>假的</script>'}]};
const course={batch:{action:'FINAL'},record:{header:['隘門國小','印領清冊'],start:'2026-12-01',end:'2026-12-04',lines:[{type:'hour',plan:'P',planName:'測試計畫',agent:'測試鐘點',id:'A',date:'2026-12-01',quantity:1,rate:400,amount:400,detail:[{date:'2026-12-01',start:'08:00',end:'08:40',className:'三甲',slot:'第1節',title:'數學',original:'原教師',reason:'公假',agent:'測試鐘點'}]},{type:'daily',id:'B',agent:'測試日薪',month:'2026-12',base:30000,research:20000,homeroom:0,quantity:1,rate:1613,amount:1613,parts:[{date:'2026-12-02',start:'08:00',end:'16:00'}]}]}};
const valid=forms=>{for(const f of forms)for(const r of f.rows)assert.equal(r.cells.reduce((n,c)=>n+c.span,0),12,f.title);assert.deepEqual(Array.from(formWorkbook(forms).slice(0,4)),[80,75,3,4]);};
test('社團單一憑證：動支、個人領款、支出明細、課程表；甲方資料皆跳脫',()=>{const forms=clubForms(snapshot,{demo:true});valid(forms);const html=reportDocument(forms);for(const word of ['申請單暨黏貼憑證用紙','身份證字號','鐘點費支出明細表','課程表','試用資料','@page{size:A4 portrait','AimenKai'])assert.ok(html.includes(word));assert.ok(!html.includes('<script>假的</script>'));assert.ok(html.includes('&lt;script&gt;假的&lt;/script&gt;'));});
test('課後班使用整批印領清冊；課務分經費與日薪，代扣不虛構',()=>{const after=clubForms({...snapshot,club:{...snapshot.club,kind:'課後班'}});valid(after);const ah=reportDocument(after);assert.match(ah,/鐘點費印領清冊/);assert.doesNotMatch(ah,/身份證字號/);const forms=courseForms(course,{term:'115test'});valid(forms);const html=reportDocument(forms);for(const word of ['薪津支出明細表','勞保費自付','健保費自付','實領金額','1,613','測試資料','鐘點費印領清冊','代課明細'])assert.ok(html.includes(word),word);assert.ok(forms.some(f=>f.title.includes('日薪')));assert.match(reportDocument(courseForms({...course,batch:{action:'VOID'}})),/已作廢/);});

test('大量鐘點日期分頁不重複核銷金額，且每頁列高預留 A4 空間',()=>{
 const teachers=Array.from({length:20},(_,i)=>({teacher_id:'t'+i,name:'教師'+i,units:30,rate:400,amount:12000}));
 const rows=teachers.flatMap(t=>Array.from({length:30},(_,i)=>({teacher_id:t.teacher_id,rate:400,units:1,starts_at:new Date(Date.UTC(2026,11,i+1,7)).toISOString(),ends_at:new Date(Date.UTC(2026,11,i+1,8)).toISOString()})));
 const fs=clubForms({...snapshot,club:{...snapshot.club,kind:'課後班'},teachers,rows,total:240000,units:600});valid(fs);
 assert.ok(fs.length>1);assert.ok(fs.every(f=>f.rows.reduce((a,r)=>a+r.h,0)<=250));
 const amounts=fs.flatMap(f=>f.rows).filter(r=>r.cells[0]?.v==='教師').map(r=>r.cells[4]?.v).filter(x=>typeof x==='number');
 assert.equal(amounts.length,20);assert.equal(amounts.reduce((a,b)=>a+b,0),240000);
});

test('使用教育部原始 TTF 與正確來源標示',()=>{const forms=clubForms(snapshot);const html=reportDocument(forms);assert.match(html,/edukai-5\.1_20251208\.ttf/);assert.match(html,/format\('truetype'\)/);assert.match(html,/中華民國教育部標準楷書 5\.1/);assert.match(new TextDecoder().decode(formWorkbook(forms)),/TW-MOE-Std-Kai/);assert.match(new TextDecoder().decode(formWorkbook(forms)),/中華民國教育部標準楷書/);});
