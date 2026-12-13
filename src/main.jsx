import React,{useEffect,useMemo,useRef,useState} from 'react';
import {version as appVersion} from '../package.json';
import ScheduleLesson from './ScheduleLesson.jsx';
import UserManual from './UserManual.jsx';
import RosterSort from './RosterSort.jsx';
import {accountOrder,studentOrder} from './roster-sort.js';
import {readAuthCallback,parseSetupLink} from './auth-callback.js';
import {createRoot} from 'react-dom/client';
import {LayoutDashboard,CalendarDays,BookOpen,Users,ClipboardCheck,FileCheck2,ArrowLeftRight,Wallet,ShieldCheck,Settings,Menu,LogOut,Plus,Search,Download,Bell,Check,Clock,Leaf,X,GraduationCap,RefreshCw,BookOpenText,Printer} from 'lucide-react';
import {ROLE_NAMES,STATUS_NAMES,FEE_NAMES,SCHEDULE_NAMES,has,dateKey,addDays,weekDays,timeText,stamp,money,enrolledOn,rosterClubMemberships,settlementPreview} from './domain.js';
import {isInitialPassword,isSchoolAccount,validSchoolPassword} from '../supabase/functions/club-account-admin/school-auth.js';
import {configured,authProjectUrl,supabase,loadDemo,resetDemo,getLoginSnapshot,getSnapshot,runAction,login,schoolPasswordRequired,callAccountService,loginStudent} from './api.js';
import {downloadCsv,downloadPayroll,printReport,downloadVoucher,previewVoucher} from './reports.js';
import {canUseModule,canEditClubSchedule} from './access.js';
import WeekCalendar from './WeekCalendar.jsx';
import LessonDetails from './LessonDetails.jsx';
import './style.css';
import './administration.css';
import './touch-workspace.css';
import {focusRole,ownAgenda,attendanceProgress,attendancePayload} from './touch-workspace.js';
import {TouchHome,Agenda,MarkButtons} from './TouchWorkspace.jsx';
import AccountImport,{PendingAccounts} from './AccountImport.jsx';
import {submitSchoolImport} from './school-import.js';
import EnrollmentManagement from './EnrollmentManagement.jsx';
import RecurringModal from './RecurringModal.jsx';
import PublicCalendar from './PublicCalendar.jsx';
import Entry,{rememberStudentCode} from './Entry.jsx';
import {cardPattern} from '../supabase/functions/club-account-admin/student-access.js';

const NAV=[['home','入口首頁',LayoutDashboard],['calendar','本週課表',CalendarDays],['clubs','社團與報名',BookOpen],['roster','課表與名冊',Users],['attendance','授課與點名',ClipboardCheck],['leave','請假與覆核',FileCheck2],['changes','異動管理',ArrowLeftRight],['billing','行政核銷',Wallet],['students','學生管理',GraduationCap],['permissions','帳號管理',ShieldCheck],['settings','學期與設定',Settings],['manual','使用手冊',BookOpenText]];
const field=(name,label,type='text',options)=>({name,label,type,options});
const opt=(rows,key='name')=>rows.map(x=>({value:x.id,label:x[key]}));
const localTime=iso=>iso?dateKey(new Date(iso))+'T'+timeText(iso):dateKey()+'T15:30';
const toISO=s=>new Date(s+':00+08:00').toISOString();
function Badge({value,label}){return <span className={'badge '+value}>{label||STATUS_NAMES[value]||value}</span>;}
function Empty({children='目前沒有資料'}){return <div className="empty"><Leaf size={28}/><p>{children}</p></div>;}
function FormModal({spec,close,busy}){const [values,setValues]=useState(spec.values||{});return <div className="overlay" onClick={close}><section className="modal" role="dialog" aria-modal="true" aria-label={spec.title} onClick={e=>e.stopPropagation()}><header><h2>{spec.title}</h2><button className="icon-btn" onClick={close} aria-label="關閉"><X/></button></header>{spec.note&&<p className="note">{spec.note}</p>}<form onSubmit={e=>{e.preventDefault();spec.submit(values);}}><div className="form-grid">{spec.fields.map(f=><label key={f.name} className={f.type==='textarea'?'wide':''}>{f.label}{f.type==='roles'?<div className="role-checks">{f.options.map(o=><label key={o.value}><input type="checkbox" checked={(values[f.name]||[]).includes(o.value)} onChange={e=>{const current=values[f.name]||[];setValues({...values,[f.name]:e.target.checked?[...current,o.value]:current.filter(r=>r!==o.value)});}}/>{o.label}</label>)}</div>:f.type==='select'?<select aria-label={f.label} disabled={f.disabled} required={f.required!==false} value={values[f.name]??''} onChange={e=>setValues({...values,[f.name]:e.target.value})}><option value="">請選擇</option>{f.options.map(o=><option key={o.value??o} value={o.value??o}>{o.label??o}</option>)}</select>:f.type==='textarea'?<textarea aria-label={f.label} required={f.required!==false} value={values[f.name]??''} onChange={e=>setValues({...values,[f.name]:e.target.value})}/>:<input aria-label={f.label} placeholder={f.placeholder} readOnly={f.readOnly} required={f.required!==false} type={f.type} autoComplete={f.type==='password'?'new-password':undefined} step={f.type==='number'?'0.5':undefined} value={values[f.name]??''} onChange={e=>setValues({...values,[f.name]:e.target.value})}/>}</label>)}</div><footer><button type="button" className="btn" onClick={close}>取消</button><button className="btn primary" disabled={busy}>{busy?'處理中…':spec.button||'確認儲存'}</button></footer></form></section></div>;}

function Support(){
 return <details className="install-help"><summary>登入需要協助</summary>
  <p>隘門國小教導處　<a href="tel:069212692;ext=20">06-9212692#20</a></p>
 </details>;
}

function InstallHelp(){
 const [prompt,setPrompt]=useState(null);
 useEffect(()=>{
  const remember=event=>{event.preventDefault();setPrompt(event);};
  window.addEventListener('beforeinstallprompt',remember);
  return ()=>window.removeEventListener('beforeinstallprompt',remember);
 },[]);
 if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone) return null;
 return <details className="install-help">
  <summary>加到手機主畫面</summary>
  {prompt&&<button type="button" className="btn primary" onClick={()=>{prompt.prompt();setPrompt(null);}}>安裝隘門課後</button>}
  <p>iPhone／iPad：在 Safari 點「分享」→「加入主畫面」。<br/>Android：在 Chrome 選單點「安裝應用程式」或「加到主畫面」。</p>
 </details>;
}

const LOGO=import.meta.env.BASE_URL+'logo.svg';
const rawCard=new URLSearchParams(location.hash.slice(1)).get('student')||'';
const studentCard=cardPattern.test(rawCard)?rawCard:null;
const authCallback=readAuthCallback(location);
if(rawCard)history.replaceState(history.state,'',location.pathname+location.search);
const siteUrl=new URL(import.meta.env.BASE_URL,location.origin).href;
if(authCallback?.proof||authCallback?.invalid){
 const clean=new URL(location.href);
 for(const key of ['type','token_hash','error','error_code','error_description'])clean.searchParams.delete(key);
 clean.hash='';
 history.replaceState(history.state,'',clean);
}
const staffRoles=Object.entries(ROLE_NAMES).filter(([role])=>['admin','clubtr','hrtr'].includes(role));
// Index once per authenticated snapshot and term, never across accounts.
function termScope(data,user,term){
 const admin=has(user,'admin');
 const activeTerm=data.terms.find(t=>t.id===term);
 const clubs=data.clubs.filter(c=>c.term_id===term);
 const byId=rows=>new Map(rows.map(row=>[row.id,row]));
 const clubById=byId(clubs),userById=byId(data.users);
 const students=data.students.filter(s=>s.term_id===term),studentById=byId(students);
 const sessions=data.sessions.filter(s=>clubById.has(s.club_id)),sessionById=byId(sessions);
 const assignedClubs=new Set(clubs.filter(c=>c.teacher_id===user.id).map(c=>c.id));
 sessions.forEach(s=>{if(s.teacher_id===user.id)assignedClubs.add(s.club_id);});
 const assignedStudents=new Set(data.enrollments.filter(e=>assignedClubs.has(e.club_id)).map(e=>e.student_id));
 const visibleStudents=students.filter(s=>admin||s.user_id===user.id||s.homeroom_id===user.id||assignedStudents.has(s.id));
 const visibleStudentIds=new Set(visibleStudents.map(s=>s.id));
 const mySessions=sessions.filter(s=>admin||s.teacher_id===user.id);
 const sessionDates=new Map(sessions.map(s=>[s.id,dateKey(new Date(s.starts_at))]));
 const leaves=data.leaves.filter(l=>visibleStudentIds.has(l.student_id)&&sessionById.has(l.session_id));
 const changes=data.changes.filter(c=>clubById.has(c.club_id));
 const ownStudent=students.find(s=>s.user_id===user.id);
 const ownEntries=data.enrollments.filter(e=>e.student_id===ownStudent?.id);
 const superseded=new Set(changes.filter(c=>c.status==='approved'&&c.supersedes_id).map(c=>c.supersedes_id));
 const enrolledClubs=new Set(data.enrollments.filter(e=>studentById.get(e.student_id)?.user_id===user.id&&e.status==='enrolled').map(e=>e.club_id));
 return {activeTerm,clubs,clubById,userById,students,studentById,sessions,sessionById,visibleStudents,mySessions,sessionDates,leaves,changes,ownStudent,ownEntries,superseded,enrolledClubs};
}

function App(){
 const actionLock=useRef(false),loggingOut=useRef(false);
 const [card,setCard]=useState(studentCard);
 const [setup,setSetup]=useState(authCallback?'verify':'');
 const [setupProof,setSetupProof]=useState(authCallback?.proof||null);
 const [setupUser,setSetupUser]=useState(null),[teacherCode,setTeacherCode]=useState('');
 const [setupMessage,setSetupMessage]=useState(authCallback?.invalid?'連結已失效，請貼上尚未使用的邀請連結或申請重設密碼。':'');
 const [recurring,setRecurring]=useState(false),[changeHistory,setChangeHistory]=useState(null);
 const [accountImport,setAccountImport]=useState(false),[issued,setIssued]=useState(null);
 const [mode,setMode]=useState(null),[data,setData]=useState(null),[user,setUser]=useState(null),[page,setPage]=useState('home'),[term,setTerm]=useState(''),[menu,setMenu]=useState(false),[modal,setModal]=useState(null),[lessonDetails,setLessonDetails]=useState(null),[lessonForm,setLessonForm]=useState(null),[busy,setBusy]=useState(false),[toast,setToast]=useState(null),[week,setWeek]=useState(dateKey()),[search,setSearch]=useState(''),[billClub,setBillClub]=useState(''),[billStart,setBillStart]=useState(addDays(weekDays(dateKey())[0],-7)),[billEnd,setBillEnd]=useState(addDays(weekDays(dateKey())[0],-1)),[preview,setPreview]=useState(null),[chosenSession,setChosenSession]=useState(''),[marks,setMarks]=useState({}),[summary,setSummary]=useState('');
 const [rosterSort,setRosterSort]=useState('class'),[rosterGroup,setRosterGroup]=useState(''),[accountDescending,setAccountDescending]=useState(false);
 const scope=useMemo(()=>user&&data?termScope(data,user,term):null,[data,user,term]);
 const revision=useRef(0);
 useEffect(()=>{
  if(!menu)return;
  const close=e=>{if(e.key==='Escape'){setMenu(false);document.querySelector('.mobile-menu')?.focus();}};
  document.addEventListener('keydown',close);
  return ()=>document.removeEventListener('keydown',close);
 },[menu]);
 const notice=(message,error=false)=>{setToast({message,error});};
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(null),6500);return()=>clearTimeout(t);},[toast]);
 useEffect(()=>{
  if(!supabase||setup||card)return;
  let active=true;
  supabase.auth.getSession().then(async({data:{session}})=>{
   if(!active||!session)return;
   try {
    await enterSignedIn(session.user.id,()=>active);
   }catch(error){if(active)notice(error.message,true);}
  });
  return ()=>{active=false;};
 },[setup,card]);
 useEffect(()=>{
  if(!configured||!authCallback?.accessToken)return;
  let active=true;
  supabase.auth.getSession().then(({data:{session}})=>{
   if(!active)return;
   if(session?.access_token!==authCallback.accessToken){
    setSetupMessage('連結已失效，請貼上尚未使用的邀請連結或申請重設密碼。');
    return;
   }
   setSetupUser(session.user.id);
   setSetup('password');
  });
  return ()=>{active=false;};
 },[]);
 useEffect(()=>{
  if(mode!=='live'||!user)return;
  loggingOut.current=false;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   // A different tab signed out or switched accounts. Discard all in-flight UI state.
   if(!loggingOut.current&&(event==='SIGNED_OUT'||(session&&session.user.id!==user.id))){
    loggingOut.current=true;
    revision.current++;
    location.replace(location.pathname);
   }
  });
  return ()=>subscription.unsubscribe();
 },[mode,user?.id]);
 useEffect(()=>{
  if(mode!=='live'||!user||busy) return;
  let current=true;
  const refresh=async()=>{
   if(document.hidden||actionLock.current)return;
   const request=++revision.current;
   try {
    const next=await getSnapshot();
    if(!current||request!==revision.current)return;
    const me=next.users.find(u=>u.id===user.id);
    if(!me||me.active===false||!canUseModule(me,page)){await logout();notice('帳號或權限變更，請重新登入。',true);return;}
    setData(next);setUser(me);
   }catch(error){
    if(current&&request===revision.current&&['P0001','42501','PGRST301'].includes(error.code)){
     await logout();
     notice('帳號已停權、失效或尚未授權，請聯絡學校。',true);
    }
   }
  };
  document.addEventListener('visibilitychange',refresh);
  return ()=>{current=false;document.removeEventListener('visibilitychange',refresh);};
 },[mode,user?.id,busy,page]);
 const enter=(d,m,id)=>{
  const u=d.users.find(x=>x.id===id);
  if(!u||u.active===false)throw Error('帳號尚未獲授權，請聯絡學校管理者。');
  const termId=(d.terms.find(t=>t.status==='active')||d.terms[0])?.id||'';
  setData(d);setUser(u);setMode(m);setTerm(termId);setBillClub(d.clubs.find(c=>c.term_id===termId)?.id||'');
 };
 async function enterSignedIn(id,isCurrent=()=>true,identity){

  if(await schoolPasswordRequired()){
   if(isCurrent()){setSetupUser(id);setSetupMessage('');setSetup('school-password');}
   return;
  }
  const snapshot=await getLoginSnapshot();
  if(identity){
   const roles=snapshot.users.find(u=>u.id===id)?.roles||[];
   const isStaff=roles.some(role=>staffRoles.some(([staff])=>staff===role));
   if((identity==='teacher')!==isStaff){
    await supabase.auth.signOut({scope:'local'});
    throw Error('請選擇你的身分登入。');
   }
  }
  if(isCurrent())enter(snapshot,'live',id);
 }
 async function signIn(identity,values){
  setBusy(true);
  try{
   const code=(values.teacher_code||'').trim().toLowerCase();
   const auth=identity==='teacher'?await login(values.username,values.password,code):
    await loginStudent({...values,last_character:values.last_character.trim()});
   setTeacherCode(code);
   await enterSignedIn(auth.user.id,()=>true,identity);
   if(identity==='student'){
    if(values.remember)rememberStudentCode(values.card);
    setCard(null);
   }
  }catch(error){notice(error.message,true);}
  finally{setBusy(false);}
 }
 const action=async(a,p)=>{
  if(busy||actionLock.current)return null;
  const request=++revision.current;
  actionLock.current=true;setBusy(true);
  try {
   const response=await runAction(mode,data,user,a,p);
   if(request!==revision.current)return null;
   const {result}=response;
   let {snapshot}=response;
   if(result?.initial_password){
    setIssued(result);
    setModal(null);
    snapshot=await getSnapshot();
   }
   if(request!==revision.current)return null;
   const account=snapshot.users.find(u=>u.id===user.id&&u.active!==false);
   if(!account||!canUseModule(account,page)){await logout();notice('帳號或權限變更，請重新登入。',true);return null;}
   setData(snapshot);setUser(account);
   setModal(null);
   if(a==='copy_term') {
    const created=result?.id||snapshot.terms.find(t=>t.name===p.name.trim())?.id;
    if(created){setTerm(created);setChosenSession('');setBillClub('');}
   }
   let message=result?.message||'已儲存';
   if(a==='import_accounts'){
    const pending=result?.pending??p.rows.filter(row=>snapshot.pending_accounts?.some(entry=>entry.email===row.email)).length;
    message='已綁定 '+(p.rows.length-pending)+' 筆，待啟用 '+pending+' 筆';
   }
   if(a==='batch_roster') message=p.preview?'預檢通過，可確認送出':'已處理 '+p.ids.length+' 筆名冊';
   notice(message+(mode==='demo'?'（僅此瀏覽器試用資料）':''));
   return snapshot;
  } catch(e) { notice(e.message,true);return null; }
  finally {actionLock.current=false;setBusy(false);}
 };
 async function importAccounts(rows,onProgress){
  if(accountImport==='legacy'){
   if(await action('import_accounts',{rows,term_id:term||null}))setAccountImport(false);
   return;
  }
  setBusy(true);
  try{
   const results=await submitSchoolImport(rows,term,callAccountService,onProgress,accountImport==='students'?'provision_students':undefined);
   try{
    const snapshot=await getSnapshot();
    setData(snapshot);
    setUser(current=>current?.id===user.id?snapshot.users.find(u=>u.id===current.id)||current:current);
   }catch{notice('匯入結果已保留，帳號列表更新失敗。',true);}
   return results;
  }finally{setBusy(false);}
 }
 const exportPayroll=async snapshot=>{
  try { await downloadPayroll(snapshot,mode==='demo'); }
  catch(e) { notice(e.message,true); }
 };
 const openForm=(title,fields,values,submit,note,button)=>setModal({title,fields,values,submit,note,button});
 const jump=p=>{
  if(!canUseModule(user,p))return;
  setPage(p);setMenu(false);setSearch('');setRosterGroup('');setPreview(null);
  window.scrollTo(0,0);
 };
 const logout=async()=>{
  loggingOut.current=true;
  revision.current++;
  setTeacherCode('');setSetupProof(null);setCard(null);
  setMenu(false);setModal(null);setLessonForm(null);setRecurring(false);setChangeHistory(null);
  setSearch('');setSummary('');setMarks({});setChosenSession('');setPreview(null);setRosterGroup('');setToast(null);
  setAccountImport(false);setIssued(null);setLessonDetails(null);setMode(null);setUser(null);setData(null);setPage('home');if(mode==='live')await supabase.auth.signOut({scope:'local'});};
 async function verifySetup(event){
  event.preventDefault();
  const proof=setupProof||parseSetupLink(String(new FormData(event.currentTarget).get('link')||''),authProjectUrl,siteUrl);
  if(!proof){setSetupMessage('無法辨識連結。請從原始郵件複製本系統的完整邀請或重設連結。');return;}
  setBusy(true);
  setSetupMessage('');
  try {
   const {data,error}=await supabase.auth.verifyOtp(proof);
   if(error||!data.session)throw Error('連結已使用或過期。若曾跳到 localhost，請改用重設密碼。');
   setSetupUser(data.session.user.id);
   setSetupProof(null);
   setSetup('password');
  }catch(error){setSetupMessage(error.message);}
  finally{setBusy(false);}
 }
 async function saveSetupPassword(event){
  event.preventDefault();setBusy(true);setSetupMessage('');
  try {
   const form=new FormData(event.currentTarget),password=String(form.get('password')||'');
   if(password!==form.get('confirm')||!validSchoolPassword(password))
    throw Error('請確認兩次密碼相同，至少 8 字元，包含英文字母及數字，且最多 72 位元組。');
   const {data:{session}}=await supabase.auth.getSession();
   if(!setupUser||session?.user.id!==setupUser)throw Error('驗證工作階段已變更，請重新開啟或重設連結。');
   if(setup==='school-password'){
    if(isInitialPassword(password))throw Error('請選擇不同於校方提供的初始密碼。');
    await callAccountService({action:'complete_setup',password,teacher_code:teacherCode});
    await supabase.auth.signOut({scope:'local'});
    notice('密碼已更新，請用新密碼登入。');
   }else{
    const {error}=await supabase.auth.updateUser({password});
    if(error)throw Error('無法儲存密碼，請重新驗證或聯絡學校。');
   }
   setSetupUser(null);setSetup('');
  }catch(error){setSetupMessage(error.message);}
  finally{setBusy(false);}
 }
 async function requestPasswordReset(event){
  event.preventDefault();setBusy(true);setSetupMessage('');
  try {
   const email=String(new FormData(event.currentTarget).get('email')||'').trim();
   const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:siteUrl});
   if(error)throw Error('目前無法寄出重設郵件，請稍後重試或聯絡學校。');
   setSetupMessage('如果帳號已建立，請查收重設密碼郵件。');
  }catch(error){setSetupMessage(error.message);}
  finally{setBusy(false);}
 }
 function showSetup(next){setSetupProof(null);setSetupMessage('');setSetup(next);}
 if(setup)return <main className="login-panel">
  <h1>{setup==='school-password'?'首次登入，請更改密碼':setup==='password'?'設定登入密碼':setup==='reset'?'申請重設密碼':'驗證邀請或重設連結'}</h1><Support/>
  {setup==='verify'&&<form onSubmit={verifySetup}>
   {setupProof?<p>按下驗證後，即可設定登入密碼。</p>:<label>郵件中的完整連結<input name="link" type="url" autoComplete="off" required/></label>}
   <button className="btn primary" disabled={!configured||busy}>驗證連結</button>
  </form>}
  {setup==='reset'&&<form onSubmit={requestPasswordReset}>
   <label>登入電子郵件<input type="email" name="email" required autoComplete="email"/></label>
   <button className="btn primary" disabled={!configured||busy}>寄送重設郵件</button>
  </form>}
  {['password','school-password'].includes(setup)&&<form onSubmit={saveSetupPassword}>
   <label>新密碼（至少 8 字元，含英文字母及數字）<input type="password" name="password" required minLength={8} autoComplete="new-password"/></label>
   <label>再輸入一次<input type="password" name="confirm" required minLength={8} autoComplete="new-password"/></label>
   <button className="btn primary" disabled={!configured||busy}>{setup==='school-password'?'儲存新密碼':'儲存密碼並登入'}</button>
  </form>}
  {setupMessage&&<p role="status">{setupMessage}</p>}
  <div className="form-actions">
   {setup==='reset'&&<button className="btn" disabled={busy} onClick={()=>showSetup('verify')}>貼上郵件連結</button>}
   {setup==='verify'&&<button className="btn" disabled={busy} onClick={()=>showSetup('reset')}>申請重設密碼</button>}
   {['verify','reset'].includes(setup)&&<button className="btn" disabled={busy} onClick={()=>showSetup('')}>回登入頁</button>}
   {setup==='school-password'&&<button className="btn" disabled={busy} onClick={async()=>{await supabase.auth.signOut({scope:'local'});setSetupUser(null);showSetup('');}}>登出</button>}
  </div>
 </main>;
 if(!user)return <>
  <Entry card={card} busy={busy} onTeacher={values=>signIn('teacher',values)} onStudent={values=>signIn('student',values)}
   onDemo={id=>enter(loadDemo(),'demo',id)} showSetup={showSetup}><InstallHelp/><Support/></Entry>
  {toast&&<div className={'toast '+(toast.error?'error':'')} role="alert">{toast.message}</div>}
 </>;
 const admin=has(user,'admin'),teacher=has(user,'clubtr')||has(user,'hrtr');
 const studentOnly=!admin&&!teacher;
 const focus=focusRole(user),focused=focus!=='office';
 const canView=id=>canUseModule(user,id);
 const modules=NAV.filter(([id])=>canView(id)).map(([id,label,Icon])=>[id,id==='roster'&&studentOnly?'個人課表':label,Icon]);
 const {activeTerm,clubs,clubById,userById,students,studentById,sessions,sessionById,visibleStudents,mySessions,sessionDates,leaves,changes,ownStudent,ownEntries}=scope;
 const title=modules.find(([id])=>id===page)?.[1]||'入口首頁';
 const clubName=id=>clubById.get(id)?.name||'社團',userName=id=>userById.get(id)?.name||'未指派',studentName=id=>studentById.get(id)?.name||'學生';
 const days=weekDays(week);
 const officeHome=page==='home'&&!focused;
 const weekSessions=officeHome||page==='calendar'||page==='roster'?sessions.filter(s=>days.includes(sessionDates.get(s.id))&&s.status!=='cancelled'):[];
 const weekChanges=officeHome?changes.filter(c=>
  c.status==='approved'&&!scope.superseded.has(c.id)&&!['add_student','remove_student'].includes(c.kind)
  &&(admin||!has(user,'stu')||scope.enrolledClubs.has(c.club_id))
  &&(c.original_dates?.some(d=>days.includes(dateKey(new Date(d))))||(c.starts_at&&days.includes(dateKey(new Date(c.starts_at)))))
 ):[];
 const todaySessions=page==='home'&&teacher&&!admin?mySessions.filter(s=>s.status!=='cancelled'&&sessionDates.get(s.id)===dateKey()).sort((a,b)=>a.starts_at.localeCompare(b.starts_at)):[];
 const rosterToday=dateKey();
 const rosterDate=activeTerm?rosterToday<activeTerm.start_date?activeTerm.start_date:
  rosterToday>activeTerm.end_date?activeTerm.end_date:rosterToday:rosterToday;
 const memberships=['roster','students'].includes(page)?rosterClubMemberships(data.enrollments,clubs,rosterDate):new Map();
 const studentClubs=id=>memberships.get(id)||[];
 const rosterMatches=s=>[s.name,s.class_name,...studentClubs(s.id).map(club=>club.name)].some(v=>v.includes(search.trim()));
 const studentAccount=s=>userById.get(s?.user_id)?.username;
 const sortStudents=studentOrder(admin?rosterSort:'class',studentAccount);
 const matchedStudents=['roster','students'].includes(page)?visibleStudents.filter(rosterMatches).sort(sortStudents):[];
 const classOptions=['roster','students'].includes(page)?[...new Set([...visibleStudents].sort(studentOrder()).map(s=>s.class_name))]:[];
 const [attendanceWeekStart,,,,,,attendanceWeekEnd]=weekDays(dateKey());
 const currentSession=mySessions.find(s=>s.id===chosenSession), roster=currentSession?data.enrollments.filter(e=>e.club_id===currentSession.club_id&&enrolledOn(e,dateKey(new Date(currentSession.starts_at)))).map(e=>studentById.get(e.student_id)).filter(Boolean):[];
 const attendanceClasses=new Map();
 for(const student of [...roster].sort(sortStudents)){
  const classmates=attendanceClasses.get(student.class_name);
  if(classmates)classmates.push(student);
  else attendanceClasses.set(student.class_name,[student]);
 }
 const externalIds=new Set(data.external_instructors||[]);
 const isExternal=id=>externalIds.has(id);
 const instructors=data.users.filter(u=>u.active!==false&&u.roles.some(r=>['clubtr','hrtr','admin'].includes(r)));
 const studentOpts=opt(visibleStudents.map(s=>({...s,name:s.class_name+' '+s.name}))),clubOpts=opt(clubs),teacherOpts=opt(instructors.filter(u=>!isExternal(u.id)));
 const canSchedule=admin&&activeTerm?.status==='active'&&clubs.length>0;
 const selectSession=id=>{
  const lesson=mySessions.find(s=>s.id===id);
  const saved=new Map(data.attendance.filter(a=>a.session_id===id).map(a=>[a.student_id,a.status]));
  const marks={};
  if(lesson)for(const e of data.enrollments){
   if(e.club_id===lesson.club_id&&enrolledOn(e,sessionDates.get(id)))marks[e.student_id]=saved.get(e.student_id)||'';
  }
  setChosenSession(id);setSummary(lesson?.summary||'');setMarks(marks);
 };
 const approvedLeaves=new Set(leaves.filter(l=>l.session_id===currentSession?.id&&l.status==='approved').map(l=>l.student_id));
 const progress=attendanceProgress(roster,marks,approvedLeaves);
 const lessonDate=currentSession?dateKey(new Date(currentSession.starts_at)):'';
 const mayMakeUp=lessonDate>=attendanceWeekStart&&lessonDate<=attendanceWeekEnd&&lessonDate<=dateKey();
 const canWithdrawLeave=(l,session)=>['pending','approved'].includes(l.status)&&(admin
  || l.created_by===user.id
  || visibleStudents.some(s=>s.id===l.student_id&&(s.user_id===user.id||(has(user,'hrtr')&&s.homeroom_id===user.id)))
  || (has(user,'clubtr')&&session?.teacher_id===user.id));
 const canWithdrawChange=c=>c.status==='pending'&&(admin||has(user,'clubtr')&&c.created_by===user.id&&clubs.some(club=>club.id===c.club_id&&club.teacher_id===user.id));
 const confirmWithdraw=(label,kind,id)=>openForm(label,[],{},()=>action(kind,{id}),
  '撤回後仍會保留紀錄。請確認後送出。','確認撤回');
 function createSchoolAccount(external){
  if(external?.id){
   openForm('開通個人帳號：'+external.name,[field('username','登入帳號')],{},
    p=>action('account_credentials',{...p,action:'create_school',name:external.name,role:'clubtr',external_id:external.id}),
    '此老師將用自己的帳號登入並操作指派的節次。初始密碼和啟用碼請個別交付。','開通帳號');
   return;
  }
  openForm('新增校用帳號',[field('username','登入帳號'),field('name','姓名'),
   field('role','角色','select',staffRoles.filter(([role])=>role!=='admin').map(([value,label])=>({value,label})))],
   {},p=>{
    return action('account_credentials',{...p,action:'create_school'});
   },
   '帳號限 2 至 40 字元，可使用英數字、底線及連字號，並以英數字開頭。初始密碼為帳號加 @Amps，啟用碼請個別交付。','建立帳號');
 }
 function accountProfile(u){
  const student=students.find(s=>s.user_id===u.id);
  const roleOpts=staffRoles.map(([value,label])=>({value,label}));
  const school=isSchoolAccount(u.email);
  const fields=school?[field('name','姓名')]:[field('username','系統帳號名稱'),field('name','姓名')];
  fields.push(field('roles','角色與權限','roles',roleOpts));
  if(student) fields.push({...field('student_number','學號（目前學期）'),required:false});
  fields.push({...field('notes','備註（僅行政可見）','textarea'),required:false});
  openForm('編修 '+u.name,fields,{...u,student_number:student?.student_number||''},
   p=>action('edit_account',{id:u.id,term_id:term||null,username:p.username,name:p.name,roles:p.roles,notes:p.notes,student_number:p.student_number}),
   school?'校用登入帳號為 '+u.username+'。':'這裡的系統帳號名稱供行政辨識。');
 }
 function inviteAdministrator(){
  openForm('邀請行政管理員',[field('name','姓名'),field('email','可收信的 Email','email')],{},
   p=>action('account_credentials',{...p,action:'invite',role:'admin'}),
   '對方須完成 Email 驗證，才會取得行政權限。','寄送邀請');
 }
 function credentials(u,kind){
  if(kind==='admin_reset'||kind==='teacher_reset'){
   const isAdmin=kind==='admin_reset';
   openForm('重設 '+u.name+' 的密碼',[],{},()=>action('account_credentials',{action:kind,id:u.id}),
    isAdmin?'重設信會寄到對方已驗證的 Email，由本人設定新密碼。':'舊密碼會失效，請將新的啟用碼交付本人。','確認重設');
   return;
  }
  const email=kind==='email';
  openForm((email?'修改登入電子郵件 ':'重設臨時密碼 ')+u.name,
   email?[field('email','新登入電子郵件','email'),field('confirmed','持有人已核對','select',[{value:'yes',label:'學校已核對新地址為同一人所有'}])]:
    [field('password','新密碼（至少 8 字元，含英文字母及數字）','password')],{},
   p=>action('account_credentials',{...p,action:kind,id:u.id,confirmed:p.confirmed==='yes'}),
   email?'更新後請用新電子郵件登入。':'請當面或透過校方安全管道交付臨時密碼。','確認更新');
 }
 function editStudent(s){
  openForm('修改學生名冊',[field('name','學生姓名'),field('class_name','班級'),field('number','座號'),
   {...field('homeroom_id','班級導師','select',opt(data.users.filter(u=>u.active!==false&&has(u,'hrtr')))),required:false}],
   {...s,homeroom_id:s.homeroom_id||''},p=>action('update_student',{...p,user_id:s.user_id}));
 }
 function issueStudent(s){
  const replace=data.student_links?.includes(s.id);
  openForm(replace?'補發 '+s.name+' 的登入連結':'發行 '+s.name+' 的登入連結',[field('openid','OpenID 數字')],{},async p=>{
   setBusy(true);
   try{
    const result=await callAccountService({action:'provision_students',term_id:term,replace,
     rows:[{class_name:s.class_name,number:s.number,name:s.name,openid:p.openid}]});
    const row=result.results?.[0];
    if(!row?.student_link)throw Error(row?.error||'無法發行登入連結。');
    setIssued({student_link:row.student_link,name:s.name});
    setModal(null);
    try{setData(await getSnapshot());}catch{notice('登入連結已發行。請關閉後重新整理名冊。',true);}
   }catch(error){notice(error.message,true);}
   finally{setBusy(false);}
  },replace?'補發後舊連結會失效。請將新連結交付學生本人。':'請輸入學生原有 OpenID 帳號的數字部分。');
 }
 function addLeave(){
  openForm('新增請假申請',[field('student_id','學生','select',studentOpts),
   field('session_id','課程節次','select',sessions.filter(s=>s.status!=='cancelled').map(s=>({value:s.id,label:`${dateKey(new Date(s.starts_at))} ${timeText(s.starts_at)} ${clubName(s.club_id)}`}))),
   field('kind','假別','select',['公假','事假','病假']),field('reason','請假事由','textarea')],
   {student_id:visibleStudents[0]?.id,kind:'事假'},p=>action('leave',p),'導師替本班登記、行政登記會直接確認。');
 }
 function addClub(course){const editing=Boolean(course?.id);openForm(editing?'修改社團':'新增社團',[field('name','社團名稱'),{...field('plan_name','計畫名稱'),readOnly:true},field('kind','課程類型','select',['社團','課後班']),field('description','社團說明','textarea'),field('teacher_id','授課教師','select',teacherOpts),field('location','上課地點'),field('capacity','名額','number'),field('rate','每節鐘點費','number'),{...field('funding_source','工作計畫'),placeholder:'如：500169-活化教學 或 捐款(課後班)'},{...field('activity_ref','母計畫名稱'),placeholder:'如：活化教學',required:false},field('registration_start','報名開始','date'),field('registration_end','報名截止','date')],{...(editing?course:{kind:'社團',capacity:20,rate:400,registration_start:dateKey(),registration_end:addDays(dateKey(),14)}),plan_name:'應付代收款',activity_ref:editing?(course.activity_ref||(course.plan_name==='應付代收款'?'':course.plan_name)||''):''},p=>action(editing?'edit_club':'create_club',{...p,plan_name:'應付代收款',term_id:term}));}
 function copyTerm(t){
  openForm('複製 '+t.name+' 學期',[field('name','新學期名稱'),field('start_date','新學期開始日期','date'),field('end_date','新學期結束日期','date')],{},
   p=>action('copy_term',{...p,id:t.id}),
   '沿用學生班級座號、帳號、導師與家長綁定。社團以草稿複製，請重新核對班級、師資及報名日期後開放。','建立新學期');
 }
 function setAccountStatus(account){
  const enabling=account.active===false;
  openForm((enabling?'復權 ':'停權 ')+account.name,[field('reason','原因','textarea')],{},p=>action('account_status',{...p,id:account.id,active:enabling}),
   enabling?'恢復原角色與既有資料綁定。':'此帳號將無法讀取或修改本系統，原始紀錄仍供校方查核。',enabling?'確認復權':'確認停權');
 }
 function exportActivity(){
  downloadCsv('活動與核銷總表',[['學期','母計畫名稱','計畫名稱','工作計畫','社團','已上課節數','已鎖定鐘點費'],...clubs.map(c=>{
   const bills=data.settlements.filter(b=>b.club_id===c.id);
   return [activeTerm.name,c.activity_ref,c.plan_name,c.funding_source,c.name,sessions.filter(s=>s.club_id===c.id&&s.status==='completed').reduce((n,s)=>n+Number(s.units),0),bills.reduce((n,b)=>n+Number(b.snapshot.total),0)];
  })]);
 }
 function addSession(){if(canSchedule)setLessonForm({});}
 function paperSignIn(session){
  openForm('補登外聘老師紙本簽到',[field('reason','紙本簽到說明','textarea')],{},
   p=>action('paper_sign_in',{session_id:session.id,reason:p.reason}),
   '請先核對老師已在紙本親簽。系統會記錄實際授課老師和你的補登紀錄。','確認補登');
 }
 function editChange(c){
 const membership=['add_student','remove_student'].includes(c.kind),source=sessions.find(s=>s.id===c.session_id),reasonOnly=membership&&c.status==='approved';
 const candidates=mySessions.filter(s=>s.club_id===c.club_id&&(s.status==='scheduled'||s.id===c.session_id));
 const values={id:c.id,expected_revision:c.revision||1,reason:c.reason,student_id:c.student_id||'',effective_date:c.effective_date||'',session_id:c.session_id||'',starts_at:localTime(c.starts_at||source?.starts_at),ends_at:localTime(c.ends_at||source?.ends_at),teacher_id:c.teacher_id||source?.teacher_id||'',units:c.units||source?.units||2,rate:c.rate??source?.rate??0};
 const fields=reasonOnly?[field('reason','異動原因／說明','textarea')]:membership?[field('student_id','學生','select',studentOpts),field('effective_date','生效日期','date'),field('reason','異動原因','textarea')]:[field('session_id','原課程（已確認者不可更換）','select',candidates.map(s=>({value:s.id,label:clubName(s.club_id)+' '+dateKey(new Date(s.starts_at))+' '+timeText(s.starts_at)}))),field('starts_at','調整後開始時間','datetime-local'),field('ends_at','調整後結束時間','datetime-local'),field('teacher_id','授課教師','select',teacherOpts),field('units','節數','number'),field('rate','每節鐘點費','number'),field('reason','異動原因','textarea')];
 openForm('編修異動：'+clubName(c.club_id),fields,values,p=>{const payload={id:c.id,expected_revision:c.revision||1,reason:p.reason};if(!reasonOnly){if(membership)Object.assign(payload,{student_id:p.student_id,effective_date:p.effective_date});else Object.assign(payload,{session_id:p.session_id,starts_at:toISO(p.starts_at),ends_at:toISO(p.ends_at),teacher_id:p.teacher_id,units:p.units,rate:p.rate});}action('edit_change',payload);},reasonOnly?'已生效的學生增退僅可編修說明；學生或日期調整請新增異動。':c.status==='pending'?'儲存後維持未確認，仍須行政覆核。':'原紀錄會保留；行政儲存後產生修訂版並生效，社團老師送出後須行政確認。','儲存編修');
 }
 function addChange(lesson){
  const allowedClubs=clubs.filter(c=>canEditClubSchedule(user,c));
  const allowedIds=new Set(allowedClubs.map(c=>c.id));
  const candidates=sessions.filter(s=>s.status==='scheduled'&&!s.signed_at&&
   (lesson?s.id===lesson.id:allowedIds.has(s.club_id)));
  openForm('提出社團異動',[{...field('club_id','社團','select',opt(allowedClubs)),disabled:Boolean(lesson)},{...field('kind','異動類型','select',[{value:'add_student',label:'新增參加學生'},{value:'remove_student',label:'學生退出社團'},{value:'reschedule',label:'單次代課／調課'},{value:'weekly',label:'自指定節次起調整每週安排'}]),disabled:Boolean(lesson)},...(lesson?[]:[{...field('student_id','學生（增退學生時填寫）','select',studentOpts),required:false},{...field('effective_date','增退生效日期','date'),required:false}]),{...field('session_id','原課程（代調課時填寫）','select',candidates.map(s=>({value:s.id,label:clubName(s.club_id)+' '+sessionDates.get(s.id)+' '+timeText(s.starts_at)}))),required:false,disabled:Boolean(lesson)},{...field('starts_at','調整後開始時間','datetime-local'),required:false},{...field('ends_at','調整後結束時間','datetime-local'),required:false},{...field('teacher_id','調整後授課教師','select',lesson&&isExternal(lesson.teacher_id)?[...teacherOpts,{value:lesson.teacher_id,label:userName(lesson.teacher_id)}]:teacherOpts),required:false},{...field('units','調整後節數','number'),required:false},{...field('rate','調整後每節費率','number'),required:false},field('reason','異動原因','textarea')],{club_id:lesson?.club_id||allowedClubs[0]?.id,kind:'reschedule',effective_date:rosterToday,
  ...(lesson&&{session_id:lesson.id,starts_at:localTime(lesson.starts_at),ends_at:localTime(lesson.ends_at),
   teacher_id:lesson.teacher_id,units:lesson.units,rate:lesson.rate})},p=>{if(!['add_student','remove_student'].includes(p.kind)&&(!p.session_id||!p.starts_at||!p.ends_at||!p.units))return notice('代調課請填寫原課程、新時間與節數。',true);if(['add_student','remove_student'].includes(p.kind)&&(!p.student_id||!p.effective_date))return notice('請填寫學生與生效日期。',true);action('change',{...p,starts_at:p.starts_at?toISO(p.starts_at):null,ends_at:p.ends_at?toISO(p.ends_at):null});},'行政送出後生效；社團老師提出後由行政確認。每週調整將以選定節次為起點，對後續未上課節次套用相同的時間位移，確認前請核對範圍。');}
 function scheduleOperation(kind){
  const eligible=s=>!s.signed_at&&s.status==='scheduled';
  const choices=opt(sessions.filter(eligible).map(s=>({...s,name:clubName(s.club_id)+' '+dateKey(new Date(s.starts_at))+' '+timeText(s.starts_at)})));
  const fields=[field('session_id',kind==='swap'?'第一個節次':'原課程節次','select',choices)];
  if(kind==='swap') fields.push(field('other_id','第二個節次','select',choices));
  fields.push(field('reason','異動原因','textarea'));
  openForm(SCHEDULE_NAMES[kind],fields,{},p=>action(kind,p),
    kind==='swap'?'互換開始時間，保留各節次原本的授課長度、教師及費率。':'完成後會更新週課表，並保留異動紀錄。');
 }
 function voidSettlement(b){
  openForm('作廢 '+clubName(b.club_id)+' 核銷', [field('reason','作廢及更正原因','textarea')],{},
    p=>action('void_settlement',{id:b.id,...p}),
    '此操作會解除期間鎖定並保留原始快照。確認會計尚未入帳或付款後再繼續。','作廢並解除鎖定');
 }
 function openPrint(snapshot,kind){
  try{printReport(snapshot,kind,'預覽',mode==='demo');}catch(error){notice(error.message,true);}
 }
 function printStudents(group,teacher,people,showClubs=false){
  const students=[...people].sort(sortStudents).map(student=>showClubs
   ?{...student,clubNames:studentClubs(student.id).map(club=>club.name)}:student);
  openPrint({group,teacher,term:activeTerm?.name,students,showClubs},'roster');
 }
 const matchesClub=(student,club)=>studentClubs(student.id).some(item=>item.id===club);
 const printGroups=studentOnly||!['roster','students'].includes(page)?[]:[
  ...classOptions.map(name=>({key:'class:'+name,name,isClass:true,people:matchedStudents.filter(s=>s.class_name===name)})),
  ...(page==='roster'?clubs.filter(club=>visibleStudents.some(s=>matchesClub(s,club.id))).map(club=>({
   key:'club:'+club.id,name:club.name,teacher:userName(club.teacher_id),people:matchedStudents.filter(s=>matchesClub(s,club.id)),
  })):[]),
 ];
 const selectedGroup=printGroups.find(g=>g.key===rosterGroup);
 const printGroup=selectedGroup||(page==='students'?printGroups[0]:undefined);
 const shownStudents=selectedGroup?.people??matchedStudents;
 const rosterSortControl=<RosterSort value={rosterSort} onChange={setRosterSort} allowAccount={admin}/>;
 const printRosterControls=printGroups.length>0&&<>
  <label className="roster-control">{page==='roster'?'班級／社團篩選':'列印名冊範圍'}
   <select value={printGroup?.key||''} onChange={event=>setRosterGroup(event.target.value)}>
    {page==='roster'&&<option value="">全部班級與社團</option>}
    {printGroups.map(g=><option key={g.key} value={g.key}>{g.isClass?'班級':'社團'} · {g.name}</option>)}
   </select>
  </label>
  <button className="btn print-control" disabled={!printGroup?.people.length} onClick={()=>printStudents(printGroup.name,printGroup.teacher||
   [...new Set(printGroup.people.map(s=>s.homeroom_id).filter(Boolean))].map(userName).join('、'),printGroup.people,printGroup.isClass)}>
   <Printer size={16}/>列印名冊
  </button>
 </>;
 const calendarRow=s=>({...s,club_name:clubName(s.club_id),location:clubById.get(s.club_id)?.location,color:clubById.get(s.club_id)?.color,
  teacher:userById.get(s.teacher_id)?.name,cancelled:s.status==='cancelled'});
 const printCalendar=()=>openPrint({week,rows:sessions.filter(s=>!studentOnly||data.enrollments.some(e=>
  e.student_id===ownStudent?.id&&e.club_id===s.club_id&&enrolledOn(e,dateKey(new Date(s.starts_at))))).map(calendarRow),
  title:studentOnly?'個人週課表':'社團週課表'},'calendar');
 const lesson=lessonDetails&&sessionById.has(lessonDetails)?calendarRow(sessionById.get(lessonDetails)):null;
 const canEditLesson=lesson&&canEditClubSchedule(user,clubById.get(lesson.club_id));
 function editLesson(){
  if(!canEditLesson)return;
  setLessonDetails(null);
  jump('changes');
  const day=sessionDates.get(lesson.id);
  const locked=admin&&data.settlements.some(b=>b.club_id===lesson.club_id&&day>=b.start_date&&day<=b.end_date);
  if(activeTerm?.status!=='active'||lesson.status!=='scheduled'||lesson.signed_at||locked){
   notice('該節次已簽到、停課、核銷鎖定或學期已封存，請在異動管理確認紀錄。',true);
   return;
  }
  addChange(lesson);
 }
 const ownLessons=studentOnly&&['home','roster'].includes(page)?ownAgenda(sessions,ownEntries,ownStudent?.id):[];
 const showCalendar=officeHome||page==='calendar'&&!studentOnly;
 // Include sessions that start before Monday and run into this week.
 const weekStart=Date.parse(days[0]+'T00:00:00+08:00'),weekEnd=Date.parse(addDays(days[6],1)+'T00:00:00+08:00');
 const weekRows=showCalendar?sessions.filter(s=>s.status!=='cancelled'&&Date.parse(s.starts_at)<weekEnd&&Date.parse(s.ends_at)>weekStart).map(calendarRow):[];
 const weekCalendar=showCalendar&&<><div className="desktop-week"><WeekCalendar sessions={weekRows} week={week} setWeek={setWeek} onEvent={row=>setLessonDetails(row.id)} onPrint={printCalendar}/></div><section className="panel mobile-agenda"><h2>本週社團</h2><Agenda sessions={weekRows} week={week} setWeek={setWeek} onOpen={row=>setLessonDetails(row.id)} onPrint={printCalendar} printLabel="列印週課表"/></section></>;
 const unfinished=page==='home'&&focus==='instructor'?mySessions.filter(s=>s.status!=='cancelled'&&!s.attendance_confirmed_at&&attendanceWeekStart<=sessionDates.get(s.id)&&sessionDates.get(s.id)<rosterToday).map(calendarRow):[];
 const bottomIds=focus==='student'?['home','clubs','roster']:['home','attendance','calendar','changes'];
 const bottomLabels={home:'首頁',clubs:'報名',roster:'課表',attendance:'點名',calendar:'課表',changes:'異動'};

 return <div className={"app-shell "+(focused?"focus-workspace":"office-workspace")}><aside className={'sidebar '+(menu?'open':'')}><a className="brand" href="#" onClick={e=>{e.preventDefault();jump('home');}}><img className="brand-icon" src={LOGO} alt=""/><div>隘門國小<small>課後活動管理系統</small></div></a><div className="sidebar-label">我的工作空間</div><nav>{modules.map(([id,label,Icon])=><button className={page===id?'active':''} aria-current={page===id?'page':undefined} key={id} onClick={()=>jump(id)}><Icon size={19}/><span>{label}</span>{id==='leave'&&leaves.some(l=>l.status==='pending')&&<i className="nav-dot"/>}</button>)}</nav><div className="sidebar-footer"><span className="avatar">{user.name[0]}</span><div><strong>{user.name}</strong><small>{user.roles.map(r=>ROLE_NAMES[r]).join('・')}</small></div><button className="icon-btn" aria-label="登出" disabled={busy} onClick={logout}><LogOut size={17}/></button></div></aside>{menu&&<div className="scrim" onClick={()=>setMenu(false)}/>}<div className="workspace"><header className="topbar"><div><button className="icon-btn mobile-menu" aria-label={menu?'關閉選單':'展開選單'} aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu/></button><span className="breadcrumb">隘門國小 · 課後活動</span></div><div className="topbar-right"><select aria-label="切換學期" value={term} onChange={e=>{setTerm(e.target.value);setRosterGroup('');setPreview(null);setChosenSession('');setMarks({});setSummary('');setSearch('');setBillClub(data.clubs.find(c=>c.term_id===e.target.value)?.id||'');}}>{data.terms.map(t=><option key={t.id} value={t.id}>{t.name} 學期{t.status==='archived'?'（封存）':''}</option>)}</select><button className="icon-btn" aria-label={focused?'返回首頁':'查看異動通知'} onClick={()=>{jump('home');if(!focused)requestAnimationFrame(()=>document.getElementById('updates')?.focus());}}>{focused?<LayoutDashboard size={19}/>:<Bell size={19}/>}</button></div></header>{mode==='demo'&&<div className="demo-banner"><span><strong>試用模式</strong> 使用假資料，操作僅儲存在此瀏覽器。請勿輸入真實個資。</span><button onClick={()=>{if(confirm('重設此瀏覽器的試用資料？')){const d=resetDemo();enter(d,'demo',user.id);setPreview(null);}}}><RefreshCw size={13}/>重設試用</button></div>}<main><div className="page-heading"><h1>{page==='home'?'課後活動首頁':title}</h1><div className="heading-date"><CalendarDays size={18}/>{dateKey().replaceAll('-',' / ')}</div></div>
 {page==='manual'&&<UserManual roles={user.roles} canView={canView} jump={jump}/>}
 {page==='home'&&focused&&<TouchHome role={focus} sessions={(studentOnly?ownLessons.filter(s=>dateKey(new Date(s.starts_at))===dateKey()):todaySessions).map(calendarRow)} jump={jump} selectSession={selectSession} onOpen={row=>setLessonDetails(row.id)} entries={ownEntries} unfinished={unfinished} clubName={clubName}/>}
  {officeHome&&<><div className="role-actions">{(admin?[['students','管理學生名冊'],['billing','鐘點費核銷'],['settings','建立或複製學期']]:[['attendance','簽到與點名'],['roster','查詢學生課表']]).map(([id,label],i)=><button key={id} className={'btn '+(i===0?'primary':'')} onClick={()=>jump(id)}>{label}</button>)}</div>{teacher&&!admin&&<section className="panel"><h2>今日授課與點名</h2>{todaySessions.length?todaySessions.map(s=><button key={s.id} className="btn" onClick={()=>{jump('attendance');selectSession(s.id);}}>{timeText(s.starts_at)} {clubName(s.club_id)} · {s.status==='completed'?'已完成點名':s.signed_at?'待點名':'待簽到'}</button>):<p>今日沒有安排授課。</p>}</section>}<section className="stats" aria-label="學期概況">
   {[[BookOpen,'本學期課程',clubs.length,'門','clubs'],[CalendarDays,'所選週課程',weekSessions.length,'次','calendar'],[Users,admin?'學生名冊':'可查詢學生',visibleStudents.length,'位',admin?'students':'roster'],[Clock,'請假待確認',leaves.filter(l=>l.status==='pending').length,'筆','leave']].map(([Icon,label,n,unit,id])=>
    <button type="button" className="stat" key={id} onClick={()=>jump(id)}><span className="stat-icon"><Icon size={22}/></span><span><small>{label}</small><strong>{n}<em>{unit}</em></strong></span></button>)}
  </section><div className="home-grid">{weekCalendar}<aside className="right-stack"><section id="updates" tabIndex={-1} className="panel updates"><div className="panel-head"><h2>異動通知</h2><span className="badge">{days[0].slice(5)} 至 {days[6].slice(5)}</span></div>{weekChanges.length?weekChanges.map(c=><article key={c.id}><span className="update-dot"/><div><strong>{clubName(c.club_id)}{SCHEDULE_NAMES[c.kind]?' · '+SCHEDULE_NAMES[c.kind]:''}</strong><p>{c.reason}</p><small>{stamp(c.created_at)} 更新</small></div></article>):<div className="calm"><Check size={24}/><strong>這週尚無課程異動</strong><p>有新的調課或代課消息，<br/>會在這裡提醒你。</p></div>}<p className="footnote">目前為站內通知；Email／推播尚未啟用。</p></section></aside></div></>}
 {page==='calendar'&&<><div className="toolbar">{admin&&<><button className="btn" disabled={!clubs.length} onClick={()=>setRecurring(true)}><CalendarDays size={16}/>批次新增週期課程</button><button className="btn primary" onClick={addSession} disabled={!canSchedule}><Plus size={16}/>安排加課</button></>}</div>{weekCalendar}</>}
 {page==='clubs'&&<>{has(user,'stu')&&!students.some(s=>s.user_id===user.id)&&<p className="notice" role="status">你的帳號尚未綁定 {data.terms.find(t=>t.id===term)?.name} 學期學生名冊，目前無法報名。請聯絡行政管理者：在「學生管理」確認目前學期的名冊。</p>}<div className="toolbar"><div className="search"><Search size={17}/><input aria-label="搜尋社團" placeholder="搜尋社團名稱" value={search} onChange={e=>setSearch(e.target.value)}/></div>{admin&&<><button className="btn" disabled={!clubs.length} onClick={()=>setRecurring(true)}><CalendarDays size={17}/>批次新增週期課程</button><button className="btn primary" onClick={()=>addClub()}><Plus size={17}/>新增社團</button></>}</div>{admin?<section className="panel"><div className="table-wrap"><table aria-label="社團管理列表"><thead><tr>{['性質','工作計畫','社團名稱','授課教師','上課地點','社團名額','開放報名狀態','修改社團細項'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{clubs.filter(c=>c.name.includes(search)).map(c=>{const entry=ownEntries.find(e=>e.club_id===c.id&&['pending','waitlisted','enrolled'].includes(e.status)&&(!e.end_date||e.end_date>=dateKey()))||ownEntries.filter(e=>e.club_id===c.id).at(-1);return <tr key={c.id}><td>{c.kind}</td><td>{c.funding_source||'—'}</td><td><strong>{c.name}</strong></td><td>{userName(c.teacher_id)}</td><td>{c.location}</td><td>{c.capacity} 人</td><td><Badge value={c.status} label={c.status!=='published'?'未開放':dateKey()<c.registration_start?'尚未開始':dateKey()>c.registration_end?'報名已截止':'開放報名'}/><small>{c.registration_start} 至 {c.registration_end}</small><button className="btn small" disabled={busy} onClick={()=>action('publish_club',{club_id:c.id})}>{c.status==='published'?'停止開放':'開放報名'}</button>{entry&&<small>報名結果：{entry.status==='pending'?'已送出，等待審核':STATUS_NAMES[entry.status]}{entry.fee_status?' · '+FEE_NAMES[entry.fee_status]:''}</small>}</td><td><button className="btn small" disabled={busy} onClick={()=>addClub(c)}>修改社團</button>{has(user,'stu')&&<button className="btn primary" disabled={busy||c.status!=='published'||!ownStudent||dateKey()<c.registration_start||dateKey()>c.registration_end||(['pending','waitlisted','enrolled'].includes(entry?.status)&&!entry.end_date)} onClick={()=>{const s=students.find(s=>s.user_id===user.id);s?action('enroll',{club_id:c.id,student_id:s.id}):notice('尚未綁定學生名冊。',true);}}>申請報名</button>}</td></tr>;})}</tbody></table></div></section>:<div className="club-grid">{clubs.filter(c=>c.name.includes(search)).map(c=>{const entry=ownEntries.find(e=>e.club_id===c.id&&['pending','waitlisted','enrolled'].includes(e.status)&&(!e.end_date||e.end_date>=dateKey()))||ownEntries.filter(e=>e.club_id===c.id).at(-1);return <article className="panel club-card" key={c.id}><div className="club-art" style={{background:c.color||'#7bb8ac'}}><GraduationCap size={60}/><span>{c.kind}</span></div><div className="club-body"><div className="row-between"><h2>{c.name}</h2><Badge value={c.status}/></div><p>{c.description}</p><div className="club-meta"><span>{userName(c.teacher_id)}</span><span>{c.location}</span><span>名額 {c.capacity} 人</span></div><small className="muted">報名：{c.registration_start} 至 {c.registration_end}</small>{entry&&<p>報名結果：{entry.status==='pending'?'已送出，等待審核':STATUS_NAMES[entry.status]}{entry.fee_status?' · '+FEE_NAMES[entry.fee_status]:''}</p>}<div className="card-actions">{has(user,'stu')&&<button className="btn primary" disabled={busy||c.status!=='published'||!ownStudent||dateKey()<c.registration_start||dateKey()>c.registration_end||(['pending','waitlisted','enrolled'].includes(entry?.status)&&!entry.end_date)} onClick={()=>{const s=students.find(s=>s.user_id===user.id);s?action('enroll',{club_id:c.id,student_id:s.id}):notice('尚未綁定學生名冊。',true);}}>申請報名</button>}</div></div></article>;})}</div>}{!clubs.length&&<Empty>尚無社團，請先建立本學期課程。</Empty>}{admin&&activeTerm&&<EnrollmentManagement key={term} term={activeTerm} clubs={clubs} students={students} enrollments={data.enrollments} busy={busy} action={action} sortControl={rosterSortControl} sortStudents={sortStudents} printRoster={(club,people)=>printStudents(club.name,userName(club.teacher_id),people)}/>}</>}
 {page==='roster'&&studentOnly&&<section className="panel"><Agenda sessions={ownLessons.map(calendarRow)} week={week} setWeek={setWeek} onOpen={row=>setLessonDetails(row.id)} onPrint={printCalendar}/></section>}
 {page==='roster'&&!studentOnly&&<section className="panel"><div className="toolbar"><div className="search"><Search size={17}/><input aria-label="搜尋學生" placeholder="搜尋班級、學生或社團" value={search} onChange={e=>setSearch(e.target.value)}/></div>{admin&&<button className="btn" onClick={()=>jump('clubs')}>報名與上課名單管理</button>}{admin&&<button className="btn" onClick={()=>jump('students')}>前往學生管理</button>}</div><div className="roster-controls">{rosterSortControl}{printRosterControls}</div><div className="table-wrap"><table><thead><tr><th>班級／座號</th><th>學生姓名</th><th>參加社團</th><th>課程安排</th></tr></thead><tbody>{shownStudents.map(s=>{const es=data.enrollments.filter(e=>e.student_id===s.id&&e.status==='enrolled');return <tr key={s.id}><td>{s.class_name} · {s.number}</td><td><strong>{s.name}</strong><small>{!admin?'':s.user_id?'帳號：'+(userById.get(s.user_id)?.username||'已綁定'):'尚未綁定帳號'}</small></td><td>{studentClubs(s.id).length?studentClubs(s.id).map(club=><span className="pill" key={club.id}>{club.name}</span>):'—'}</td><td>{weekSessions.filter(x=>es.some(e=>e.club_id===x.club_id&&enrolledOn(e,sessionDates.get(x.id)))).map(x=><div key={x.id} className="schedule-line">{dateKey(new Date(x.starts_at)).slice(5)} {timeText(x.starts_at)}–{timeText(x.ends_at)}　{clubName(x.club_id)}</div>)}</td></tr>;})}</tbody></table></div>{!shownStudents.length&&<Empty>沒有符合條件的學生。</Empty>}<p className="footnote">課程安排依目前所選週次；名冊僅顯示你有權限查看的學生。</p></section>}
 {page==='leave'&&<section className="panel"><div className="panel-head"><div><h2>請假紀錄</h2><p>已確認假單才會帶入正式點名</p></div><button className="btn primary" onClick={addLeave}><Plus size={16}/>新增請假</button></div>{leaves.length?<div className="table-wrap"><table><thead><tr><th>學生／社團</th><th>日期</th><th>假別與事由</th><th>狀態</th><th>覆核與撤回</th></tr></thead><tbody>{leaves.map(l=>{const s=sessionById.get(l.session_id);return <tr key={l.id}><td><strong>{studentName(l.student_id)}</strong><small>{clubName(s?.club_id)}</small></td><td>{s?dateKey(new Date(s.starts_at)):''}</td><td>{l.kind}<small>{l.reason}</small></td><td><Badge value={l.status} label={l.status==='withdrawn'?'已撤回':undefined}/>{s?.attendance_confirmed_at&&l.status==='approved'&&data.attendance.find(a=>a.session_id===s.id&&a.student_id===l.student_id)?.status!=='leave'&&<small className="warning-text">點名待更正</small>}</td><td>{l.status==='pending'&&(admin||studentById.get(l.student_id)?.homeroom_id===user.id)?<><button className="btn small" disabled={busy} onClick={()=>action('review_leave',{id:l.id,status:'approved'})}>確認</button> <button className="btn small" disabled={busy} onClick={()=>action('review_leave',{id:l.id,status:'rejected'})}>不通過</button></>:l.reviewed_by&&userName(l.reviewed_by)} {canWithdrawLeave(l,s)&&<button className="btn small" disabled={busy} onClick={()=>confirmWithdraw('撤回假單','withdraw_leave',l.id)}>撤回假單</button>}</td></tr>;})}</tbody></table></div>:<Empty>目前沒有請假申請。</Empty>}</section>}
 {page==='attendance'&&<section className="panel attendance-panel"><div className="panel-head"><h2>課程紀錄與點名</h2>{admin&&<button className="btn" onClick={addSession} disabled={!canSchedule}><Plus size={16}/>安排加課</button>}</div><label>選擇課程<select value={chosenSession} onChange={e=>selectSession(e.target.value)}><option value="">請選擇上課節次</option>{mySessions.filter(s=>s.status!=='cancelled'&&(admin||s.id===chosenSession||sessionDates.get(s.id)>=attendanceWeekStart&&sessionDates.get(s.id)<=attendanceWeekEnd)).sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).map(s=><option key={s.id} value={s.id}>{dateKey(new Date(s.starts_at))} {timeText(s.starts_at)} {clubName(s.club_id)} · {STATUS_NAMES[s.status]}</option>)}</select></label>{currentSession&&currentSession.status!=='cancelled'&&<><div className="session-summary"><div className="session-details"><span title={userName(currentSession.teacher_id)}>{userName(currentSession.teacher_id)} · {currentSession.units} 節</span><span>{currentSession.signed_at?'已簽到 · '+stamp(currentSession.signed_at):'尚未簽到'}</span></div><button className="btn" disabled={busy||!!currentSession.signed_at||!mayMakeUp||(isExternal(currentSession.teacher_id)&&new Date(currentSession.starts_at)>new Date())} onClick={()=>isExternal(currentSession.teacher_id)?paperSignIn(currentSession):action('sign_in',{session_id:currentSession.id})}><Check size={16}/>{isExternal(currentSession.teacher_id)?'補登紙本簽到':lessonDate===dateKey()?'教師簽到':'補登簽到'}</button></div><label>當節課程摘要<textarea aria-label="當節課程摘要" value={summary} onChange={e=>setSummary(e.target.value)} placeholder="記錄本次授課內容…"/></label><p className="notice">請逐一確認出缺席；已核准請假會自動帶入。全員出席時，可使用快速確認，再個別修正。</p><div className="roster-controls">{rosterSortControl}{roster.length>0&&<button className="btn small print-control" onClick={()=>printStudents(clubName(currentSession.club_id),userName(currentSession.teacher_id),roster)}><Printer size={16}/>列印上課名冊</button>}</div><div className="attendance-progress" role="status"><span>出席 {progress.present}</span><span>遲到 {progress.late}</span><span>缺席 {progress.absent}</span><span>請假 {progress.leave}</span><span className="unmarked">待確認 {progress.unmarked}</span><button className="btn" disabled={busy||!mayMakeUp||!progress.unmarked} onClick={()=>{if(confirm('確認其餘未點名學生皆出席？'))setMarks(old=>({...old,...Object.fromEntries(roster.filter(s=>!approvedLeaves.has(s.id)&&!['present','late','absent'].includes(old[s.id])).map(s=>[s.id,'present']))}));}}>其餘皆出席</button></div><table className="attendance-table"><thead><tr><th scope="col">學生</th><th scope="col">請假</th><th scope="col">出缺席</th></tr></thead>{Array.from(admin&&rosterSort==='account'?new Map([['',[...roster].sort(sortStudents)]]):attendanceClasses,([className,classmates])=><tbody key={className}>{className&&<tr className="attendance-class"><th scope="rowgroup" colSpan={3}>{className}</th></tr>}{classmates.map(s=>{const l=leaves.find(l=>l.session_id===currentSession.id&&l.student_id===s.id&&['pending','approved'].includes(l.status));return <tr key={s.id}><td title={s.name}>{s.name}{admin&&rosterSort==='account'&&<small>{s.class_name} · {s.number}</small>}</td><td>{l?<span className={'badge '+l.status}>{l.kind}・{l.status==='approved'?'已准':'待審'}</span>:'—'}</td><td><MarkButtons student={s} approved={l?.status==='approved'} mark={marks[s.id]} onChange={v=>setMarks(old=>({...old,[s.id]:v}))}/></td></tr>;})}</tbody>)}</table><div className="form-actions"><button className="btn primary" disabled={busy||!mayMakeUp||!currentSession.signed_at||!summary.trim()||progress.unmarked>0||new Date(currentSession.starts_at)>new Date()} onClick={()=>action('attendance',{session_id:currentSession.id,summary,marks:attendancePayload(roster,marks,approvedLeaves)})}>{lessonDate===dateKey()?'儲存摘要並確認點名':'儲存補點紀錄'}</button></div></>}</section>}
 {page==='changes'&&<section className="panel"><div className="panel-head"><div><h2>社團異動紀錄</h2><p>學生增退、代課、停補課與雙向調課</p></div><div className="form-actions">{admin&&<><button className="btn" disabled={busy||!canSchedule} onClick={addSession}>安排加課</button>{['cancel','swap'].map(kind=><button key={kind} className="btn" disabled={busy||!canSchedule} onClick={()=>scheduleOperation(kind)}>{SCHEDULE_NAMES[kind]}</button>)}</>}<button className="btn primary" onClick={()=>addChange()}><Plus size={16}/>新增異動</button></div></div>{changes.length?<div className="table-wrap"><table><thead><tr><th>社團</th><th>類型／原因</th><th>生效日期或新時間</th><th>狀態</th><th>操作</th></tr></thead><tbody>{changes.map(c=><tr key={c.id}><td>{clubName(c.club_id)}</td><td>{{add_student:'學生加入',remove_student:'學生退出',reschedule:'代課／調課',weekly:'每週安排調整',...SCHEDULE_NAMES}[c.kind]}<small>{c.reason}</small></td><td>{['add_student','remove_student'].includes(c.kind)?c.effective_date:stamp(c.starts_at)}</td><td><Badge value={c.status} label={c.status==='withdrawn'?'已撤回':undefined}/>{c.supersedes_id&&<small>修訂版本</small>}{changes.some(n=>n.supersedes_id===c.id&&['pending','approved'].includes(n.status))&&<small>已有後續修訂</small>}</td><td>{canSchedule&&c.kind==='cancel'&&c.status==='approved'&&!changes.some(item=>item.kind==='makeup'&&item.session_id===c.session_id)&&sessions.some(s=>s.id===c.session_id&&s.status==='cancelled')&&<button className="btn small" disabled={busy} onClick={()=>setLessonForm({source:sessions.find(s=>s.id===c.session_id)})}>安排補課</button>}{canWithdrawChange(c)&&<button className="btn small" disabled={busy} onClick={()=>confirmWithdraw('撤回異動','withdraw_change',c.id)}>撤回異動</button>}{c.status!=='withdrawn'&&!SCHEDULE_NAMES[c.kind]&&(admin||(c.created_by===user.id&&clubs.find(x=>x.id===c.club_id)?.teacher_id===user.id))&&!changes.some(n=>n.supersedes_id===c.id&&['pending','approved'].includes(n.status))&&<button className="btn small" disabled={busy} onClick={()=>editChange(c)}>編修</button>} {(c.edit_history?.length>0)&&<button className="btn small" onClick={()=>setChangeHistory(c)}>編修紀錄</button>} {admin&&c.status==='pending'&&<><button className="btn small" disabled={busy} onClick={()=>action('review_change',{id:c.id,status:'approved'})}>確認生效</button> <button className="btn small" disabled={busy} onClick={()=>action('review_change',{id:c.id,status:'rejected'})}>不通過</button></>}</td></tr>)}</tbody></table></div>:<Empty>尚無異動紀錄，原有課程照常進行。</Empty>}</section>}
 {page==='billing'&&admin&&<><section className="panel"><div className="panel-head"><div><h2>分期核算鐘點費</h2><p>先選社團與期間，核對後再產出並鎖定</p></div><button className="btn" disabled={!clubs.length} onClick={exportActivity}>匯出活動與核銷總表</button></div><div className="billing-filters"><label>核算社團<select value={billClub} onChange={e=>{setBillClub(e.target.value);setPreview(null);}}><option value="">選擇社團</option>{clubs.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>起日<input type="date" value={billStart} onChange={e=>{setBillStart(e.target.value);setPreview(null);}}/></label><label>迄日<input type="date" value={billEnd} onChange={e=>{setBillEnd(e.target.value);setPreview(null);}}/></label><button className="btn primary" onClick={()=>{try{setPreview(settlementPreview(data,billClub,billStart,billEnd));}catch(e){notice(e.message,true);}}}>預覽核算</button></div>{preview&&<div className="billing-preview"><div className="row-between"><h3>本期核算結果</h3><strong className="total">{money(preview.total)}</strong></div><table><thead><tr><th>授課教師</th><th>節數</th><th>單價</th><th>請領金額</th></tr></thead><tbody>{preview.teachers.map((t,i)=><tr key={i}><td>{t.name}</td><td>{t.units}</td><td>{money(t.rate)}</td><td>{money(t.amount)}</td></tr>)}</tbody></table><div className="form-actions"><button className="btn" onClick={()=>previewVoucher(preview,mode==='demo','DRAFT')}>預覽核銷憑證／PDF</button><button className="btn" onClick={()=>printReport(preview,'sign','預覽',mode==='demo')}>預覽簽到表</button><button className="btn primary" disabled={busy} onClick={async()=>{if(confirm('確認產出並鎖定此社團的選取期間？鎖定後無法直接修改授課紀錄。')){const next=await action('settle',{club_id:billClub,start_date:billStart,end_date:billEnd});if(next)setPreview(null);}}}>確認產出並鎖定</button></div></div>}</section><section className="panel"><h2>已鎖定核銷</h2>{data.settlements.filter(b=>clubs.some(c=>c.id===b.club_id)).length?<div className="table-wrap"><table><thead><tr><th>社團／期間</th><th>金額</th><th>紙本狀態</th><th>文件</th></tr></thead><tbody>{data.settlements.filter(b=>clubs.some(c=>c.id===b.club_id)).map(b=><tr key={b.id}><td><strong>{clubName(b.club_id)}</strong><small>{b.start_date} — {b.end_date}</small></td><td>{money(b.snapshot.total)}<small>已鎖定</small></td><td><button className="btn small" onClick={()=>action('paper_done',{id:b.id})}>{b.paper_done?'紙本已完成':'待紙本簽章'}</button></td><td><button className="btn small" onClick={()=>exportPayroll(b.snapshot)}><Download size={14}/>下載核算明細 Excel</button> <button className="btn small" onClick={()=>downloadVoucher(b.snapshot,mode==='demo')}><Download size={14}/>下載憑證 Excel</button> <button className="btn small" onClick={()=>previewVoucher(b.snapshot,mode==='demo')}>預覽憑證／PDF</button> <button className="btn small" onClick={()=>printReport(b.snapshot,'sign',b.id,mode==='demo')}>簽到表</button> {!b.paper_done&&<button className="btn small" disabled={busy} onClick={()=>voidSettlement(b)}>作廢並更正</button>}</td></tr>)}</tbody></table></div>:<Empty>尚無核銷紀錄。試用模式可選足球小將與上一週體驗核銷。</Empty>}<p className="footnote">依鎖定快照自動選擇社團單一鐘點費憑證或課後班印領清冊，A4 直式。可先預覽 PDF 並下載可編輯 Excel；機敏欄位於本機填寫。</p>{(data.voided_settlements||[]).some(b=>clubs.some(c=>c.id===b.club_id))&&<details><summary>已作廢核銷紀錄</summary>{data.voided_settlements.filter(b=>clubs.some(c=>c.id===b.club_id)).map(b=><p key={b.id}>{clubName(b.club_id)} · {b.start_date} 至 {b.end_date} · {money(b.snapshot.total)}<br/>{stamp(b.voided_at)}　{userName(b.voided_by)}　{b.void_reason}</p>)}</details>}</section></>}
 {page==='students'&&admin&&<section className="panel">
  <div className="panel-head"><div><h2>{activeTerm?.name} 學生名冊</h2><p>匯入名冊時會自動建立學生帳號。</p></div>
   <button className="btn primary" disabled={busy} onClick={()=>setAccountImport('students')}><Plus size={16}/>批次匯入學生</button></div>
  <div className="toolbar"><div className="search"><Search size={17}/><input aria-label="搜尋學生名冊" placeholder="搜尋姓名或班級" value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
  <div className="roster-controls">{rosterSortControl}{printRosterControls}</div>
  <div className="table-wrap"><table><thead><tr><th>班級／座號</th><th>姓名</th><th>登入狀態</th><th>操作</th></tr></thead><tbody>
   {students.filter(s=>[s.name,s.class_name,studentAccount(s)||''].some(v=>v.includes(search.trim()))).sort(sortStudents).map(s=>{
    const linked=data.student_links?.includes(s.id);
    return <tr key={s.id}><td>{s.class_name} · {s.number}</td><td>{s.name}{studentAccount(s)&&<small>{studentAccount(s)}</small>}</td>
     <td>{linked?'連結已發行':s.user_id?'帳號已建立，待發行連結':'待建立帳號'}</td>
     <td><button className="btn small" disabled={busy||activeTerm?.status!=='active'} onClick={()=>editStudent(s)}>編修名冊</button>{' '}
      <button className="btn small" disabled={busy||mode==='demo'||activeTerm?.status!=='active'} onClick={()=>issueStudent(s)}>{linked?'補發登入連結':'發行登入連結'}</button></td>
    </tr>;
   })}
  </tbody></table></div>
  {!students.length&&<Empty>目前學期尚無學生。請使用「批次匯入學生」。</Empty>}
 </section>}
 {page==='permissions'&&admin&&<><section className="panel"><div className="panel-head"><div><h2>帳號與權限</h2><p>行政帳號需先完成 Email 驗證；老師首次登入須更改密碼。</p></div><div className="form-actions"><button className="btn primary" disabled={busy||mode==='demo'} onClick={()=>createSchoolAccount()}><Plus size={16}/>新增校用帳號</button>{mode==='live'&&<button className="btn" disabled={busy} onClick={inviteAdministrator}>邀請行政管理員</button>}<button className="btn" disabled={busy} onClick={()=>setAccountImport('school')}><Plus size={16}/>批次匯入校用帳號</button></div></div><details className="note"><summary>既有電子郵件帳號</summary><button className="btn small" disabled={busy} onClick={()=>setAccountImport('legacy')}>匯入既有電子郵件帳號</button></details>{data.users.filter(u=>u.active!==false&&has(u,'admin')&&u.email&&!u.email.endsWith('.invalid')).length<2&&<p className="notice">目前完成 Email 驗證的行政未滿兩位。請用「邀請行政管理員」邀請其他行政。</p>}<div className="table-wrap"><table><thead><tr><th aria-sort={accountDescending?'descending':'ascending'}><button className="btn small" onClick={()=>setAccountDescending(!accountDescending)}>帳號 {accountDescending?'↓':'↑'}</button></th><th>名稱</th><th>角色</th><th>帳號狀態</th><th>設定</th></tr></thead><tbody>{data.users.filter(u=>!isExternal(u.id)&&u.roles.some(role=>staffRoles.some(([staff])=>role===staff))&&!u.email?.endsWith('@test.aimen.invalid')).sort((a,b)=>(accountDescending?-1:1)*accountOrder(a,b)).map(u=><tr key={u.id}><td>{u.username}{u.email&&<small>{isSchoolAccount(u.email)?'校用帳號':u.email}</small>}</td><td>{u.name}{students.find(s=>s.user_id===u.id)?.student_number&&<small>學號 {students.find(s=>s.user_id===u.id).student_number}</small>}{u.notes&&<small>{u.notes}</small>}</td><td>{u.roles.filter(r=>r!=='stu'&&r!=='guardian').map(r=><span className="pill" key={r}>{ROLE_NAMES[r]}</span>)}</td><td>{u.active===false?'已停權':has(u,'admin')&&(!u.email||u.email.endsWith('.invalid'))?'待完成 Email 驗證':'使用中'}</td><td><button className="btn small" disabled={busy} onClick={()=>accountProfile(u)}>編修資料與權限</button> {mode==='live'&&!has(u,'admin')&&<>{!isSchoolAccount(u.email)&&<button className="btn small" disabled={busy} onClick={()=>credentials(u,'email')}>修改登入電子郵件</button>} <button className="btn small" disabled={busy} onClick={()=>credentials(u,isSchoolAccount(u.email)?'teacher_reset':'password')}>重設密碼</button></>}{mode==='live'&&has(u,'admin')&&<button className="btn small" disabled={busy||!u.active||!u.email||u.email.endsWith('.invalid')} onClick={()=>credentials(u,'admin_reset')}>寄送密碼重設信</button>}{u.id!==user.id&&<button className="btn small" disabled={busy} onClick={()=>setAccountStatus(u)}>{u.active===false?'復權':'停權'}</button>}</td></tr>)}</tbody></table></div></section><PendingAccounts entries={(data.pending_accounts||[]).filter(x=>staffRoles.some(([staff])=>staff===x.role))} students={data.students} terms={data.terms} busy={busy} action={action}/></>}
 {page==='permissions'&&admin&&externalIds.size>0&&<section className="panel"><h2>外聘老師</h2>
   {data.users.filter(u=>isExternal(u.id)).sort(studentOrder()).map(u=><div className="setting-row" key={u.id}><strong>{u.name}</strong>
    <span>{u.active===false?'已停用':'可排課，尚無登入帳號'}</span>
    <button className="btn small" disabled={busy||mode==='demo'||u.active===false} onClick={()=>createSchoolAccount(u)}>開通個人帳號</button>
    <button className="btn small" disabled={busy} onClick={()=>setAccountStatus(u)}>{u.active===false?'恢復排課':'停用排課'}</button>
   </div>)}
 </section>}
 {page==='settings'&&admin&&<><section className="panel"><div className="panel-head"><h2>學期管理</h2><button className="btn primary" onClick={()=>openForm('建立新學期',[field('name','學期名稱，例如 115-2'),field('start_date','開始日期','date'),field('end_date','結束日期','date')],{},p=>action('add_term',p))}><Plus size={16}/>新增學期</button></div>{data.terms.map(t=><div className="setting-row" key={t.id}><div><strong>{t.name}</strong><small>{t.start_date} 至 {t.end_date}</small></div><Badge value={t.status==='active'?'進行中':'archived'}/><button className="btn small" disabled={busy} onClick={()=>copyTerm(t)}>複製此學期</button>{t.status==='active'&&<button className="btn small" onClick={()=>{if(confirm('封存後將停止該學期的業務修改，確定封存？'))action('archive_term',{id:t.id});}}>封存學期</button>}</div>)}</section><section className="panel"><h2>連線與版本</h2><div className="setting-row"><span>資料模式</span><strong>{mode==='demo'?'瀏覽器本機試用':'Supabase 雲端'}</strong></div><div className="setting-row"><span>版本</span><strong>{appVersion}</strong></div></section><section className="panel"><h2>最近操作</h2>{data.audit.slice(0,12).map(a=><div className="setting-row" key={a.id}><span>{a.actor||userName(a.created_by)} · {({leave:'提出請假',review_leave:'覆核請假',enroll:'申請報名',admit:'錄取調整',attendance:'確認點名',sign_in:'教師簽到',paper_sign_in:'補登外聘老師紙本簽到',activate_external_instructor:'開通外聘老師個人帳號',change:'提出異動',edit_change:'編修異動',review_change:'覆核異動',settle:'分期核銷',roles:'調整權限',save_club:'建立社團',add_session:'新增節次',publish_club:'切換報名',paper_done:'紙本簽章狀態',add_term:'新增學期',archive_term:'封存學期',add_student:'新增學生',withdraw_leave:'撤回假單',withdraw_change:'撤回異動',edit_account:'編修帳號',copy_term:'複製學期',account_status:'帳號停復權',link_guardian:'綁定家長',prepare_admin_account:'新增行政管理帳號',unlink_guardian:'解除家長綁定',guardian_leave:'家長請假',edit_club:'修改社團',import_accounts:'批次匯入帳號',claim_account:'啟用帳號',cancel_account:'取消待啟用帳號',batch_roster:'批次名單',fee_status:'登記繳費',void_settlement:'作廢核銷',...SCHEDULE_NAMES})[a.action]||'系統操作'}</span><small>{stamp(a.created_at)}{a.detail?.reason?' · '+a.detail.reason:''}</small></div>)}</section></>}
 </main>{focused&&<nav className="touch-bottom" aria-label="快速操作">{bottomIds.map(id=>{const Icon=NAV.find(n=>n[0]===id)[2];return <button key={id} type="button" className={page===id?'active':''} aria-current={page===id?'page':undefined} onClick={()=>jump(id)}><Icon size={22}/>{bottomLabels[id]}</button>;})}<button type="button" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={22}/>更多</button></nav>}<footer className="app-footer">隘門國小課後活動管理系統 <span>讓每一份用心，都有清楚的紀錄。</span></footer></div>{accountImport&&admin&&<AccountImport type={accountImport} term={activeTerm} busy={busy} demo={mode==='demo'} snapshot={data} close={()=>setAccountImport(false)} save={importAccounts}/>}{recurring&&<RecurringModal data={data} clubs={clubs} busy={busy} onClose={()=>setRecurring(false)} onBatchSave={async (groups,progress)=>{if(busy||actionLock.current)return;actionLock.current=true;setBusy(true);let current=data,done=0;try{for(const p of groups){const response=await runAction(mode,current,user,'batch_sessions',p);current=response.snapshot;done++;setData(current);progress({done,total:groups.length});}notice('已完成 '+done+' 組課程匯入');}catch(err){progress({done,total:groups.length,error:'已停止：'+err.message});notice(err.message,true);}finally{actionLock.current=false;setBusy(false);}}} onSave={async p=>{const next=await action('batch_sessions',p);if(next)setRecurring(false);}}/>}{changeHistory&&<div className="overlay" onClick={()=>setChangeHistory(null)}><section className="modal" role="dialog" aria-modal="true" aria-label="異動編修紀錄" onClick={e=>e.stopPropagation()}><header><h2>異動編修紀錄</h2><button className="icon-btn" aria-label="關閉紀錄" onClick={()=>setChangeHistory(null)}><X/></button></header><p>目前原因：{changeHistory.reason}</p>{(changeHistory.edit_history||[]).map((h,i)=><div className="panel" key={i}><strong>{stamp(h.edited_at)} · {userName(h.edited_by)}</strong><p className="note">編修前：{h.before.reason}</p>{h.before.starts_at&&<p>原時間：{stamp(h.before.starts_at)} — {stamp(h.before.ends_at)}</p>}{h.before.effective_date&&<p>原生效日：{h.before.effective_date}</p>}<p>原授課教師：{userName(h.before.teacher_id)} · 原節數：{h.before.units??'—'} · 原費率：{h.before.rate??'—'}</p></div>)}</section></div>}{issued&&<div className="overlay"><section className="modal" role="dialog" aria-modal="true" aria-label="校用帳號已建立"><header><h2>{issued.student_link?'學生登入連結已發行':'校用帳號已建立'}</h2></header>{issued.student_link?<><p>請將登入碼或連結個別交付給 {issued.name}。</p><p>登入碼 <code>{issued.student_link.split('#student=')[1]}</code></p><button className="btn" onClick={()=>downloadCsv('學生登入連結',[['姓名','登入碼','登入連結'],[issued.name,issued.student_link.split('#student=')[1],issued.student_link]])}>下載登入連結</button></>:<><p>登入帳號 <strong>{issued.username}</strong></p><p>初始密碼 <code>{issued.initial_password}</code></p>{issued.teacher_code&&<p>首次啟用碼 <code>{issued.teacher_code}</code></p>}<p className="note">請將登入資料個別交付給帳號持有人。</p></>}<footer><button className="btn primary" onClick={()=>setIssued(null)}>完成</button></footer></section></div>}{lessonForm&&<ScheduleLesson clubs={clubs} teachers={instructors.map(u=>({...u,external:isExternal(u.id)}))} source={lessonForm.source} busy={busy} close={()=>!busy&&setLessonForm(null)} save={async p=>{if(await action('schedule_lesson',p))setLessonForm(null);}}/>}{lesson&&<LessonDetails lesson={lesson} canEdit={canEditLesson} close={()=>setLessonDetails(null)} edit={editLesson}/>}{modal&&<FormModal key={modal.title} spec={modal} close={()=>!busy&&setModal(null)} busy={busy}/>} {toast&&<div className={'toast '+(toast.error?'error':'')} role="alert">{toast.message}</div>}</div>;
}
const embedCalendar=new URLSearchParams(location.search).get('embed')==='calendar';
createRoot(document.getElementById('root')).render(embedCalendar?<main className="calendar-embed"><PublicCalendar/></main>:<App/>);
