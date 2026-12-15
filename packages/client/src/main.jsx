import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { SCHOOL, CLASSES as INITIAL_CLASSES, SLOTS, SEED, TEACHERS_SEED } from "./data";
import "./style.css";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const API = "";

function freshState() {
  const tt = {};
  INITIAL_CLASSES.forEach((name) => {
    tt[name] = [0, 1, 2, 3, 4].map((day) =>
      SEED[name] ? [...SEED[name][day]] : Array(day < 4 ? 7 : 6).fill("")
    );
  });
  return { tt, classes: [...INITIAL_CLASSES], teachers: JSON.parse(JSON.stringify(TEACHERS_SEED)), sp: {}, showPhone: true, showEmail: true, courses: [], log: [], alerts: { on: false, dg: true, st: true, en: true } };
}

function normalize(value) { return String(value).replace("?", "").trim().toUpperCase(); }
function parts(value) { return (value || "").split("/").map((item) => item.trim()).filter(Boolean); }
function minutes(value) { const [h, m] = value.split(":"); return Number(h) * 60 + Number(m); }
function dayNow() { return (new Date().getDay() + 6) % 7; }
function nowMinutes() { const date = new Date(); return date.getHours() * 60 + date.getMinutes(); }
function fmt(value) { return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`; }

function Header({ me, onLogout, theme, onTheme }) {
  return <header>
    <img src="/logo.png" alt="Zainab Memorial Academy" />
    <div><b>{SCHOOL.name}</b><small>{me?.name} ({me?.role})</small></div>
    <button className="btn mode" onClick={onTheme}>{theme === "dark" ? "☀️ Light" : "🌙 Dark"}</button>
    <button className="btn" onClick={onLogout}>Sign out</button>
  </header>;
}

function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault(); setError("");
    const result = await onLogin(username, password);
    if (result === false) setError("Username or password is wrong. Check it and try again.");
    if (result === null) setError("Cannot reach the school server. Try again.");
  }
  return <main className="login"><div className="card">
    <img src="/logo.png" alt="School logo" /><h1>{SCHOOL.name}</h1><p className="mut">{SCHOOL.motto}</p>
    <form onSubmit={submit}>
      <label>Username<input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></label>
      <button className="btn pri">Sign in</button><p className="err">{error}</p>
    </form>
    <p className="mut">Forgot your password? Ask the school admin to reset it.<br />Students: your class code, for example SS2. Teachers: the username the school gave you.</p>
  </div></main>;
}

function weekTable(state, cell) {
  const today = dayNow();
  const now = nowMinutes();
  function table(slots, days, title) {
    let period = 0;
    return <div key={title}><h3>{title}</h3><div className="sc"><table>
      <thead><tr><th>Time</th>{days.map((day) => <th key={day} className={day === today ? "today" : ""}>{DAYS[day]}</th>)}</tr></thead>
      <tbody>{slots.map((slot, slotIndex) => {
        if (slot[2]) return <tr className="brk" key={slotIndex}><th>{slot[0]}{slot[1] ? `–${slot[1]}` : ""}</th><td colSpan={days.length}>{slot[2]}</td></tr>;
        const index = period++;
        return <tr key={slotIndex}><th>{slot[0]}–{slot[1]}</th>{days.map((day) => <td key={day} className={day === today && now >= minutes(slot[0]) && now < minutes(slot[1]) ? "now" : ""}>{cell(day, index)}</td>)}</tr>;
      })}</tbody>
    </table></div></div>;
  }
  return <>{table(state, [0, 1, 2, 3], "Monday to Thursday")}{table(SLOTS.fri, [4], "Friday")}</>;
}

function TimetableWeek({ state, renderCell }) {
  return <>{weekTable(SLOTS.mt, renderCell)}{weekTable(SLOTS.fri, renderCell)}</>;
}

function SubjectModal({ subject, className, state, onClose }) {
  if (!subject) return null;
  const teachers = state.teachers.filter((teacher) =>
    teacher.subjects.map(normalize).includes(normalize(subject))
    && (!teacher.classes.length || teacher.classes.map(normalize).includes(normalize(className)))
  );
  return <div id="modal" className="on" onClick={(event) => event.target.id === "modal" && onClose()}><div>
    <h3 style={{ marginTop: 0 }}>{subject} · {className}</h3>
    {teachers.length ? teachers.map((teacher) => <p key={teacher.user}><b>{teacher.name}</b>{state.showPhone && teacher.phone && <><br />📞 <a href={`tel:${teacher.phone}`}>{teacher.phone}</a></>}{state.showEmail && teacher.email && <><br />✉️ <a href={`mailto:${teacher.email}`}>{teacher.email}</a></>}</p>) : <p className="mut">Teacher details have not been added yet.</p>}
    <button className="btn pri" onClick={onClose}>Close</button>
  </div></div>;
}

function StudentPage({ me, state }) {
  const [modal, setModal] = useState(null);
  const subjectCell = (day, index) => {
    const subjects = parts(state.tt[me.cls]?.[day]?.[index]);
    return subjects.length ? subjects.map((subject) => <button className="sub" key={subject} onClick={() => setModal({ subject, className: me.cls })}>{subject}</button>) : <span className="mut">–</span>;
  };
  return <><div className="card"><h2>{me.cls} timetable</h2>{dayNow() > 4 && <p className="notice">📅 No school today (weekend). Showing the normal weekly timetable.</p>}
    <p className="mut">Tap any subject to see the teacher’s name, phone and email. Two subjects in one box means the groups learn different subjects at the same time.</p>
    {weekTable(SLOTS.mt, subjectCell)}
  </div><SubjectModal subject={modal?.subject} className={modal?.className} state={state} onClose={() => setModal(null)} /></>;
}

function TeacherPage({ me, state }) {
  const teacher = state.teachers.find((item) => item.user === me.user) || { subjects: [], classes: [] };
  const [modal, setModal] = useState(null);
  const [logs, setLogs] = useState([]);
  const teaches = (className, subject) => teacher.subjects.map(normalize).includes(normalize(subject)) && (!teacher.classes.length || teacher.classes.map(normalize).includes(normalize(className)));
  const lessons = useMemo(() => {
    const day = dayNow(); if (day > 4) return [];
    const slots = day < 4 ? SLOTS.mt : SLOTS.fri;
    const result = [];
    slots.filter((slot) => !slot[2]).forEach((slot, index) => {
      state.classes.forEach((className) => parts(state.tt[className]?.[day]?.[index]).forEach((subject) => {
        if (teaches(className, subject)) result.push({ s: slot[0], e: slot[1], c: className, p: subject });
      }));
    });
    return result.sort((a, b) => minutes(a.s) - minutes(b.s));
  }, [state, teacher]);
  const teacherCell = (day, index) => {
    const items = [];
    state.classes.forEach((className) => {
      const subjects = parts(state.tt[className]?.[day]?.[index]).filter((subject) => teaches(className, subject));
      if (subjects.length) items.push(<button className="sub" key={className} onClick={() => setModal({ subject: subjects.join(" / "), className })}><b>{className}</b> {subjects.join(" / ")}</button>);
    });
    return items.length ? items : <span className="mut">–</span>;
  };
  function ring(title, body) {
    setLogs((existing) => [`${new Date().toTimeString().slice(0, 5)} ${title}: ${body}`, ...existing].slice(0, 8));
    if (Notification.permission === "granted") new Notification(title, { body });
  }
  useEffect(() => {
    if (!state.alerts.on) return;
    const tick = () => {
      const day = dayNow(); if (day > 4) return;
      const current = nowMinutes();
      if (state.alerts.dg && current >= 420 && current < 480) ring("Good morning", lessons.length ? lessons.map((lesson) => `${lesson.s} ${lesson.p} (${lesson.c})`).join("; ") : "You have no periods today.");
      lessons.forEach((lesson) => {
        const start = minutes(lesson.s), end = minutes(lesson.e);
        if (state.alerts.st && current >= start - 5 && current < start) ring("Starts in 5 min", `${lesson.p} with ${lesson.c} at ${lesson.s}`);
        if (state.alerts.en && current >= end - 5 && current < end) ring("Ends in 5 min", `${lesson.p} with ${lesson.c} ends at ${lesson.e}`);
      });
    };
    const timer = setInterval(tick, 15000); tick();
    return () => clearInterval(timer);
  }, [state, lessons]);
  const digest = dayNow() > 4 ? "No school today." : lessons.length ? `You have ${lessons.length} period(s) today: ${lessons.map((lesson) => `${lesson.s}–${lesson.e} ${lesson.p} (${lesson.c})`).join("; ")}.` : "You have no periods today.";
  return <><div className="card"><h2>Today</h2>{dayNow() > 4 && <p className="notice">📅 Weekend: no school today. Enjoy your rest!</p>}<p>{digest}</p>
    <p className="mut">Lesson alerts are {state.alerts.on ? <b>ON</b> : <b>OFF</b>}.</p>
    <div className="row"><button className="btn" onClick={() => Notification.requestPermission().then((permission) => alert(permission === "granted" ? "Alerts turned on" : "Alerts blocked in your browser"))}>Turn on phone/browser alerts</button><button className="btn" onClick={() => ring("Test alert", "This is how your lesson alerts will look.")}>Send me a test alert</button></div>
    <div id="alog" className="mut">{logs.length ? logs.map((log) => <div key={log}>🔔 {log}</div>) : "Alerts appear here: a 7:00 AM summary, and reminders 5 minutes before each period."}</div>
  </div><div className="card"><h2>{me.name}’s week</h2><p className="mut">Subjects: {teacher.subjects.join(", ") || "none set yet"}{teacher.classes.length ? ` · Classes: ${teacher.classes.join(", ")}` : ""}</p>
    {weekTable(SLOTS.mt, teacherCell)}
  </div><SubjectModal subject={modal?.subject} className={modal?.className} state={state} onClose={() => setModal(null)} /></>;
}

function AdminPage({ state, setState, save }) {
  const [tab, setTab] = useState("periods");
  const [activeClass, setActiveClass] = useState(state.classes[0] || "");
  const [editing, setEditing] = useState(null);
  const [showPasswords, setShowPasswords] = useState(false);
  const [previewDay, setPreviewDay] = useState(Math.min(dayNow(), 4));
  const [teacherDraft, setTeacherDraft] = useState({ name:"", user:"", pass:"", subjects:"", classes:"", phone:"", email:"" });
  const tabs = [["periods","Periods"],["teachers","Teachers"],["courses","Courses & Classes"],["alerts","Alerts"],["settings","Settings & Log"]];
  const audit = (text) => { const next = { ...state, log: [`${new Date().toLocaleString()} — ${text}`, ...(state.log || [])].slice(0, 80) }; setState(next); save(next); };

  function updateTeacherDraft(field, value) { setTeacherDraft((draft) => ({ ...draft, [field]: value })); }
  function saveTeacher() {
    const teacher = { name:teacherDraft.name.trim(), user:teacherDraft.user.trim(), pass:teacherDraft.pass || teacherDraft.pass, subjects:teacherDraft.subjects.split(",").map((item) => item.trim()).filter(Boolean), classes:teacherDraft.classes.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean), phone:teacherDraft.phone.trim(), email:teacherDraft.email.trim() };
    if (!teacher.name || !teacher.user) return;
    let teachers;
    if (editing !== null) teachers = state.teachers.map((item, index) => index === editing ? { ...teacher, pass: teacher.pass || item.pass } : item);
    else { if (!teacher.pass) teacher.pass = Math.random().toString(36).slice(2, 10); teachers = [...state.teachers, teacher]; }
    const next = { ...state, teachers }; setState(next); save(next); audit(editing !== null ? `Updated teacher ${teacher.name}` : `Added teacher ${teacher.name}`); setEditing(null); setTeacherDraft({ name:"", user:"", pass:"", subjects:"", classes:"", phone:"", email:"" });
  }
  function editTeacher(index) { const teacher = state.teachers[index]; setEditing(index); setTeacherDraft({ name:teacher.name, user:teacher.user, pass:"", subjects:teacher.subjects.join(", "), classes:(teacher.classes || []).join(", "), phone:teacher.phone || "", email:teacher.email || "" }); }

  const periodCell = (day, index) => <input value={state.tt[activeClass]?.[day]?.[index] || ""} onChange={(event) => {
    const tt = structuredClone(state.tt); tt[activeClass][day][index] = event.target.value; setState({ ...state, tt });
  }} />;

  return <><div className="row tabs">{tabs.map(([id, label]) => <button key={id} className={`btn ${tab === id ? "pri" : ""}`} onClick={() => setTab(id)}>{label}</button>)}</div>
    {tab === "periods" && <div className="card"><div className="row"><b>Class</b><select value={activeClass} onChange={(e) => setActiveClass(e.target.value)}>{state.classes.map((name) => <option key={name}>{name}</option>)}</select><button className="btn pri" onClick={() => { save(state); audit(`Saved timetable for ${activeClass}`); }}>Save timetable</button></div><p className="mut">Use / for two subjects at the same time.</p>{weekTable(SLOTS.mt, periodCell)}</div>}
    {tab === "teachers" && <div className="card"><h2>Teachers</h2><button className="btn" onClick={() => setShowPasswords(!showPasswords)}>{showPasswords ? "Hide" : "Show"} passwords</button>
      <div className="sc"><table><thead><tr><th>Name</th><th>Username</th><th>Password</th><th>Subjects</th><th>Classes</th><th>Contact</th><th></th></tr></thead><tbody>{state.teachers.map((teacher, index) => <tr key={teacher.user}><td>{teacher.name}</td><td>{teacher.user}</td><td>{showPasswords ? <code>{teacher.pass}</code> : "••••••••"}</td><td>{teacher.subjects.join(", ")}</td><td>{teacher.classes.join(", ") || "All"}</td><td>{teacher.phone}<br />{teacher.email}</td><td><button className="btn" onClick={() => editTeacher(index)}>Edit</button> <button className="btn" onClick={() => { const pass = prompt("New password", teacher.pass); if (pass) { const next = structuredClone(state); next.teachers[index].pass = pass.trim(); setState(next); save(next); } }}>Reset</button> <button className="btn" onClick={() => { if (confirm("Remove this teacher?")) { const next = structuredClone(state); next.teachers.splice(index, 1); setState(next); save(next); } }}>Remove</button></td></tr>)}</tbody></table></div>
      <h3>{editing !== null ? "Edit teacher" : "Add teacher"}</h3><div className="row"><input placeholder="Name" value={teacherDraft.name} onChange={(e) => updateTeacherDraft("name", e.target.value)} /><input placeholder="Username" value={teacherDraft.user} onChange={(e) => updateTeacherDraft("user", e.target.value)} /><input placeholder="Password" value={teacherDraft.pass} onChange={(e) => updateTeacherDraft("pass", e.target.value)} /><input placeholder="Phone" value={teacherDraft.phone} onChange={(e) => updateTeacherDraft("phone", e.target.value)} /><input placeholder="Email" value={teacherDraft.email} onChange={(e) => updateTeacherDraft("email", e.target.value)} /></div><div className="row"><input placeholder="Subjects, e.g. MATHS, PHY" value={teacherDraft.subjects} onChange={(e) => updateTeacherDraft("subjects", e.target.value)} /><input placeholder="Classes (blank = all)" value={teacherDraft.classes} onChange={(e) => updateTeacherDraft("classes", e.target.value)} /><button className="btn pri" onClick={saveTeacher}>{editing !== null ? "Save changes" : "Add teacher"}</button>{editing !== null && <button className="btn" onClick={() => { setEditing(null); setTeacherDraft({ name:"", user:"", pass:"", subjects:"", classes:"", phone:"", email:"" }); }}>Cancel</button>}</div>
    </div>}
    {tab === "courses" && <><div className="card"><h2>Courses</h2><div className="row"><input id="course" placeholder="New course, e.g. FRENCH" /><button className="btn pri" onClick={() => { const input = document.querySelector("#course"); const course = input.value.trim().toUpperCase(); if (course) { const next = structuredClone(state); next.courses = [...new Set([...(next.courses || []), course])]; setState(next); save(next); } }}>Add course</button></div></div><div className="card"><h2>Classes and passwords</h2><div className="row"><input id="class" placeholder="New class, e.g. SS1B" /><button className="btn pri" onClick={() => { const input = document.querySelector("#class"); const name = input.value.trim().toUpperCase(); if (!name || state.classes.includes(name)) return; const next = structuredClone(state); next.classes.push(name); next.tt[name] = [0,1,2,3,4].map((day) => Array(day < 4 ? 7 : 6).fill("")); setState(next); save(next); }}>Add class</button></div><div className="sc"><table><thead><tr><th>Class</th><th>Login</th><th>Password</th><th></th></tr></thead><tbody>{state.classes.map((name) => <tr key={name}><td>{name}</td><td>{name.toLowerCase()}</td><td>{showPasswords ? state.sp[name] || `ZMA-${name}` : "••••••••"}</td><td><button className="btn" onClick={() => { const pass = prompt(`New password for ${name}`, `ZMA-${name}`); if (pass) { const next = structuredClone(state); next.sp[name] = pass.trim(); setState(next); save(next); } }}>Reset password</button></td></tr>)}</tbody></table></div></div></>}
    {tab === "alerts" && <div className="card"><h2>Lesson alerts</h2>{[["on","Alerts switched ON for teachers"],["dg","7:00 AM morning digest"],["st","5 minutes before a period starts"],["en","5 minutes before a period ends"]].map(([key, label]) => <label key={key} style={{ display:"block" }}><input type="checkbox" checked={state.alerts[key]} onChange={(event) => { const next = structuredClone(state); next.alerts[key] = event.target.checked; setState(next); save(next); }} /> {label}</label>)}<div className="row" style={{ marginTop:12 }}><input id="testEmail" type="email" placeholder="Send a test email to…" /><button className="btn" onClick={async () => { const to = document.querySelector("#testEmail").value.trim(); const token = sessionStorage.getItem("zma_tok"); try { const response = await fetch(`${API}/api/test-email`, { method:"POST", headers:{ "Content-Type":"application/json", "X-Token":token }, body:JSON.stringify({ to }) }); const result = await response.json(); alert(response.ok ? (result.result === "dry-run" ? "Email is not configured; check the server log." : "Test email sent") : result.error || "Email could not be sent"); } catch { alert("Cannot reach the school server"); } }}>Send test email</button></div></div>}
    {tab === "settings" && <><div className="card"><h2>Privacy and admin</h2><label><input type="checkbox" checked={state.showPhone} onChange={(event) => { const next = structuredClone(state); next.showPhone = event.target.checked; setState(next); save(next); }} /> Students can see teacher phone numbers</label><br /><label><input type="checkbox" checked={state.showEmail} onChange={(event) => { const next = structuredClone(state); next.showEmail = event.target.checked; setState(next); save(next); }} /> Students can see teacher emails</label></div><div className="card"><h2>Backup</h2><button className="btn" onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type:"application/json" })); const link = document.createElement("a"); link.href=url; link.download=`zma-backup-${new Date().toISOString().slice(0,10)}.json`; link.click(); }}>Download backup</button></div><div className="card"><h2>Activity log</h2>{(state.log || []).length ? state.log.map((entry) => <div className="mut" key={entry}>{entry}</div>) : <p className="mut">No changes yet.</p>}</div></>}
  </>;
}

function App() {
  const [state, setState] = useState(() => { try { return JSON.parse(localStorage.getItem("zma_v1")) || freshState(); } catch { return freshState(); } });
  const [me, setMe] = useState(() => { try { return JSON.parse(sessionStorage.getItem("zma_user")); } catch { return null; } });
  const [theme, setTheme] = useState(() => localStorage.getItem("zma_theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));

  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.setProperty("--pri", SCHOOL.color); document.title = SCHOOL.name; localStorage.setItem("zma_theme", theme); }, [theme]);

  useEffect(() => {
    const token = sessionStorage.getItem("zma_tok"); if (!token) return;
    fetch("/api/state", { headers: { "X-Token": token } }).then(async (response) => {
      if (response.status === 401) { sessionStorage.clear(); setMe(null); return; }
      if (response.ok) { const next = await response.json(); setState(next); localStorage.setItem("zma_v1", JSON.stringify(next)); }
    }).catch(() => {});
  }, []);

  async function login(username, password) {
    try {
      const response = await fetch("/api/login", { method:"POST", headers:{ "Content-Type":"application/json" }, body:JSON.stringify({ u:username, p:password }) });
      if (response.status === 429) return null;
      if (!response.ok) return false;
      const account = await response.json(); sessionStorage.setItem("zma_tok", account.token); delete account.token; sessionStorage.setItem("zma_user", JSON.stringify(account)); setMe(account); return true;
    } catch { return null; }
  }
  function save(next) {
    localStorage.setItem("zma_v1", JSON.stringify(next));
    if (me?.role === "admin") fetch("/api/state", { method:"PUT", headers:{ "Content-Type":"application/json", "X-Token":sessionStorage.getItem("zma_tok") }, body:JSON.stringify(next) }).catch(() => {});
  }
  function logout() { sessionStorage.removeItem("zma_user"); sessionStorage.removeItem("zma_tok"); setMe(null); window.history.pushState({}, "", "/"); }

  const footer = [SCHOOL.motto, SCHOOL.address, SCHOOL.phone, SCHOOL.email].filter(Boolean).join(" | ");
  return <>{me && <Header me={me} onLogout={logout} theme={theme} onTheme={() => setTheme(theme === "dark" ? "light" : "dark")} />}
    <main>{!me ? <Login onLogin={login} /> : me.role === "student" ? <StudentPage me={me} state={state} /> : me.role === "teacher" ? <TeacherPage me={me} state={state} /> : <AdminPage state={state} setState={setState} save={save} />}</main>
    <footer>{footer}</footer>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
