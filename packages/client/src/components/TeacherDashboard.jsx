const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export default function TeacherDashboard({ dashboard }) {
  const groupedLessons = DAYS.map(day => ({
    day,
    lessons: dashboard.lessons.filter(lesson => lesson.day === day)
  }));

  return <div className="teacher-dashboard">
    <div className="card teacher-welcome"><p className="eyebrow">TEACHER DASHBOARD</p><h1>Hello, {dashboard.teacher.name}</h1>
      <p className="mut">Your timetable and teaching assignments.</p>
      {dashboard.teacher.subjects?.length > 0 && <p>{dashboard.teacher.subjects.map(subject => <span className="pill" key={subject}>{subject}</span>)}</p>}
    </div>
    {!dashboard.assigned
      ? <div className="card notice">Your account is ready. An administrator still needs to assign your subjects and classes.</div>
      : <div className="card"><h2>My timetable</h2>{groupedLessons.map(({ day, lessons: dayLessons }) => <section className="teacher-day" key={day}>
        <h3>{day}</h3>{dayLessons.length ? <div className="sc"><table><thead><tr><th>Time</th><th>Class</th><th>Subject</th></tr></thead><tbody>{dayLessons.map((lesson, index) => <tr key={`${lesson.s}-${lesson.c}-${index}`}><td>{lesson.s}–{lesson.e}</td><td>{lesson.c}</td><td>{lesson.p}</td></tr>)}</tbody></table></div> : <p className="mut">No assigned periods.</p>}
      </section>)}</div>}
  </div>;
}
