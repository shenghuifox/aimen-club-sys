import {dateKey,enrolledOn,has} from './domain.js';

export function focusRole(user){
 if(has(user,'admin')||has(user,'hrtr'))return 'office';
 return has(user,'clubtr')?'instructor':'student';
}
export function ownAgenda(sessions,enrollments,studentId){
 if(!studentId)return [];
 return sessions.filter(s=>s.status!=='cancelled'&&enrollments.some(e=>e.student_id===studentId&&e.club_id===s.club_id&&enrolledOn(e,dateKey(new Date(s.starts_at))))).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
}
export function attendanceProgress(roster,marks,approved){
 const counts={present:0,absent:0,late:0,leave:0,unmarked:0};
 for(const student of roster){const mark=approved.has(student.id)?'leave':marks[student.id];counts[approved.has(student.id)?'leave':['present','absent','late'].includes(mark)?mark:'unmarked']++;}
 return counts;
}
export function attendancePayload(roster,marks,approved){
 if(attendanceProgress(roster,marks,approved).unmarked)throw Error('尚有未點名學生，請逐一確認。');
 return Object.fromEntries(roster.map(s=>[s.id,approved.has(s.id)?'present':marks[s.id]]));
}
