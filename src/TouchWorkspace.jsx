import React from 'react';
import {ChevronRight,CheckCircle2,Clock,MapPin,Users} from 'lucide-react';
import {dateKey,timeText,STATUS_NAMES,weekDays,addDays} from './domain.js';

export function LessonCards({sessions,empty='今天沒有課程。',onOpen,actionLabel}){
 return <div className="touch-lessons">{sessions.length? sessions.map(s=><button type="button" className="touch-lesson" key={s.id} onClick={()=>onOpen(s)}>
  <span className="lesson-time"><Clock size={16}/>{timeText(s.starts_at)}–{timeText(s.ends_at)}</span>
  <strong>{s.club_name}</strong><span className="lesson-place"><MapPin size={16}/>{s.location||'地點待確認'}</span>
  {s.teacher&&<span className="lesson-place"><Users size={16}/>{s.teacher}</span>}
  <span className="lesson-action">{actionLabel?.(s)||'查看課程'}<ChevronRight size={18}/></span>
 </button>):<p className="touch-empty">{empty}</p>}</div>;
}

export function Agenda({sessions,week,setWeek,onOpen,onPrint,printLabel='列印個人週課表'}){
 const days=weekDays(week),today=dateKey();
 return <div className="touch-agenda"><div className="touch-week-tools">
  <button className="btn" onClick={()=>setWeek(addDays(week,-7))}>上一週</button><strong>{days[0].slice(5)} – {days[6].slice(5)}</strong><button className="btn" onClick={()=>setWeek(addDays(week,7))}>下一週</button>
 </div><div className="touch-week-tools"><button className="btn" onClick={()=>setWeek(today)}>回本週</button>{onPrint&&<button className="btn print-control" onClick={onPrint}>{printLabel}</button>}</div>
 {days.map((day,i)=><section className={'agenda-day '+(day===today?'today':'')} key={day}><h3>週{'一二三四五六日'[i]} · {day.slice(5)} {day===today?'（今天）':''}</h3><LessonCards sessions={sessions.filter(s=>dateKey(new Date(s.starts_at))===day)} onOpen={onOpen} empty="沒有安排課程。"/></section>)}</div>;
}

export function TouchHome({role,sessions,unfinished=[],jump,selectSession,onOpen,entries,clubName}){
 const isStudent=role==='student';
 return <div className="touch-home">
 <section className="panel"><div className="panel-head"><h2>{isStudent?'我的今日課程':'今日授課與點名'}</h2><span className="badge">{dateKey().slice(5)}</span></div><LessonCards sessions={sessions} onOpen={s=>{if(isStudent)onOpen(s);else{jump('attendance');selectSession(s.id);}}} actionLabel={s=>isStudent?'查看時間與地點':s.attendance_confirmed_at?'已完成 · 查看':s.signed_at?'進行點名':'開始簽到'}/></section>
 {!isStudent&&unfinished.length>0&&<section className="panel"><h2>本週尚待完成的課程</h2>{unfinished.map(s=><button type="button" className="btn full" key={s.id} onClick={()=>{jump('attendance');selectSession(s.id);}}>{dateKey(new Date(s.starts_at)).slice(5)} · {s.club_name} · {s.signed_at?'待點名':'待簽到'}</button>)}</section>}
 {isStudent&&<section className="panel"><h2>我的報名結果</h2>{entries.length?entries.map(e=><div className="touch-result" key={e.id}><span>{clubName(e.club_id)}</span><strong>{STATUS_NAMES[e.status]||e.status}</strong></div>):<p className="touch-empty">還沒有報名紀錄。</p>}</section>}
 </div>;
}

export function MarkButtons({student,approved,mark,onChange}){
 if(approved)return <span className="mark-approved"><CheckCircle2 size={18}/>已核准請假</span>;
 return <div className="mark-buttons" role="group" aria-label={student.name+'出缺席'}>{['present','late','absent'].map(v=><button type="button" key={v} className={'mark '+v} aria-pressed={mark===v} onClick={()=>onChange(v)}>{STATUS_NAMES[v]}</button>)}</div>;
}
