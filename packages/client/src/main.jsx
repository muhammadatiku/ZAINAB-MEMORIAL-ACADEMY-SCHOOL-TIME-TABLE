import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { SCHOOL, CLASSES as INITIAL_CLASSES, SLOTS } from "./data";
import { apiFetch as fetch } from "./api";
import "./style.css";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function freshState() {
  const tt = {};
  INITIAL_CLASSES.forEach((name) => {
    tt[name] = [0, 1, 2, 3, 4].map((day) =>
      Array(day < 4 ? 7 : 6).fill("")
    );
  });
  return { tt, classes: [...INITIAL_CLASSES], teachers: [], showPhone: true, showEmail: true, courses: [], log: [], alerts: { on: false, dg: true, st: true, en: true } };
}

function minutes(value) { const [h, m] = value.split(":"); return Number(h) * 60 + Number(m); }
function dayNow() { return (new Date().getDay() + 6) % 7; }
function nowMinutes() { const date = new Date(); return date.getHours() * 60 + date.getMinutes(); }

function Header({ theme, onTheme, user, onLogout }) {
  return <header>
    <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Zainab Memorial Academy" />
    <div><b>{SCHOOL.name}</b></div>
    {user && <small>{user.name} · {user.role}</small>}
    {user && <button className="btn" onClick={onLogout}>Sign out</button>}
    <button className="btn mode" onClick={onTheme}>{theme === "dark" ? "☀️ Light" : "🌙 Dark"}</button>
  </header>;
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

function AdminPage({ state, setState, save }) {
  const [tab, setTab] = useState("periods");
  const [activeClass, setActiveClass] = useState(state.classes[0] || "");
  const [editing, setEditing] = useState(null);
  const [teacherDraft, setTeacherDraft] = useState({ name:"", email:"", subjects:"", classes:"", phone:"" });
  const tabs = [["periods","Periods"],["teachers","Teachers"],["courses","Courses & Classes"],["alerts","Alerts"],["settings","Settings & Log"]];
  const audit = (text) => { const next = { ...state, log: [`${new Date().toLocaleString()} — ${text}`, ...(state.log || [])].slice(0, 80) }; setState(next); save(next); };

  function updateTeacherDraft(field, value) { setTeacherDraft((draft) => ({ ...draft, [field]: value })); }
  function saveTeacher() {
    const teacher = { name:teacherDraft.name.trim(), email:teacherDraft.email.trim(), subjects:teacherDraft.subjects.split(",").map((item) => item.trim()).filter(Boolean), classes:teacherDraft.classes.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean), phone:teacherDraft.phone.trim() };
    if (!teacher.name) { alert("Enter the teacher's name."); return; }
    const teachers = editing !== null
      ? state.teachers.map((item, index) => index === editing ? teacher : item)
      : [...state.teachers, teacher];
    const action = editing !== null ? `Updated teacher ${teacher.name}` : `Added teacher ${teacher.name}`;
    const next = { ...state, teachers, log: [`${new Date().toLocaleString()} — ${action}`, ...(state.log || [])].slice(0, 80) };
    setState(next); save(next); setEditing(null); setTeacherDraft({ name:"", email:"", subjects:"", classes:"", phone:"" });
  }
  function editTeacher(index) { const teacher = state.teachers[index]; setEditing(index); setTeacherDraft({ name:teacher.name, email:teacher.email || "", subjects:teacher.subjects.join(", "), classes:(teacher.classes || []).join(", "), phone:teacher.phone || "" }); }

  const periodCell = (day, index) => <input value={state.tt[activeClass]?.[day]?.[index] || ""} onChange={(event) => {
    const tt = structuredClone(state.tt);
    if (!tt[activeClass]) tt[activeClass] = [0,1,2,3,4].map((dayIndex) => Array(dayIndex < 4 ? 7 : 6).fill(""));
    tt[activeClass][day][index] = event.target.value; setState({ ...state, tt });
  }} />;

  return <><div className="row tabs">{tabs.map(([id, label]) => <button key={id} className={`btn ${tab === id ? "pri" : ""}`} onClick={() => setTab(id)}>{label}</button>)}</div>
    {tab === "periods" && <div className="card"><div className="row"><b>Class</b><select value={activeClass} onChange={(e) => setActiveClass(e.target.value)}>{state.classes.map((name) => <option key={name}>{name}</option>)}</select><button className="btn pri" onClick={() => { save(state); audit(`Saved timetable for ${activeClass}`); }}>Save timetable</button></div><p className="mut">Use / for two subjects at the same time.</p>{weekTable(SLOTS.mt, periodCell)}</div>}
    {tab === "teachers" && <div className="card"><h2>Teachers</h2>
      <div className="sc"><table><thead><tr><th>Name</th><th>Email</th><th>Subjects</th><th>Classes</th><th>Phone</th><th></th></tr></thead><tbody>{state.teachers.map((teacher, index) => <tr key={`${teacher.email}-${index}`}><td>{teacher.name}</td><td>{teacher.email}</td><td>{teacher.subjects.join(", ")}</td><td>{teacher.classes.join(", ") || "All"}</td><td>{teacher.phone}</td><td><button className="btn" onClick={() => editTeacher(index)}>Edit</button> <button className="btn" onClick={() => { if (confirm("Remove this teacher?")) { const next = structuredClone(state); next.teachers.splice(index, 1); setState(next); save(next); } }}>Remove</button></td></tr>)}</tbody></table></div>
      <h3>{editing !== null ? "Edit teacher" : "Add teacher"}</h3><div className="row"><input placeholder="Name" value={teacherDraft.name} onChange={(e) => updateTeacherDraft("name", e.target.value)} /><input type="email" placeholder="Email" value={teacherDraft.email} onChange={(e) => updateTeacherDraft("email", e.target.value)} /><input placeholder="Phone" value={teacherDraft.phone} onChange={(e) => updateTeacherDraft("phone", e.target.value)} /></div><div className="row"><input placeholder="Subjects, e.g. MATHS, PHY" value={teacherDraft.subjects} onChange={(e) => updateTeacherDraft("subjects", e.target.value)} /><input placeholder="Classes (blank = all)" value={teacherDraft.classes} onChange={(e) => updateTeacherDraft("classes", e.target.value)} /><button className="btn pri" onClick={saveTeacher}>{editing !== null ? "Save changes" : "Add teacher"}</button>{editing !== null && <button className="btn" onClick={() => { setEditing(null); setTeacherDraft({ name:"", email:"", subjects:"", classes:"", phone:"" }); }}>Cancel</button>}</div>
    </div>}
    {tab === "courses" && <><div className="card"><h2>Courses</h2><div className="row"><input id="course" placeholder="New course, e.g. FRENCH" /><button className="btn pri" onClick={() => { const input = document.querySelector("#course"); const course = input.value.trim().toUpperCase(); if (course) { const next = structuredClone(state); next.courses = [...new Set([...(next.courses || []), course])]; setState(next); save(next); } }}>Add course</button></div></div><div className="card"><h2>Classes</h2><div className="row"><input id="class" placeholder="New class, e.g. SS1B" /><button className="btn pri" onClick={() => { const input = document.querySelector("#class"); const name = input.value.trim().toUpperCase(); if (!name || state.classes.includes(name)) return; const next = structuredClone(state); next.classes.push(name); next.tt[name] = [0,1,2,3,4].map((day) => Array(day < 4 ? 7 : 6).fill("")); setState(next); save(next); }}>Add class</button></div><div className="sc"><table><thead><tr><th>Class</th></tr></thead><tbody>{state.classes.map((name) => <tr key={name}><td>{name}</td></tr>)}</tbody></table></div></div></>}
    {tab === "alerts" && <div className="card"><h2>Lesson alerts</h2>{[["on","Alerts switched ON for teachers"],["dg","7:00 AM morning digest"],["st","5 minutes before a period starts"],["en","5 minutes before a period ends"]].map(([key, label]) => <label key={key} style={{ display:"block" }}><input type="checkbox" checked={state.alerts[key]} onChange={(event) => { const next = structuredClone(state); next.alerts[key] = event.target.checked; setState(next); save(next); }} /> {label}</label>)}</div>}
    {tab === "settings" && <><div className="card"><h2>Privacy</h2><label><input type="checkbox" checked={state.showPhone} onChange={(event) => { const next = structuredClone(state); next.showPhone = event.target.checked; setState(next); save(next); }} /> Include teacher phone numbers in timetable data</label><br /><label><input type="checkbox" checked={state.showEmail} onChange={(event) => { const next = structuredClone(state); next.showEmail = event.target.checked; setState(next); save(next); }} /> Include teacher emails in timetable data</label></div><div className="card"><h2>Backup</h2><button className="btn" onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type:"application/json" })); const link = document.createElement("a"); link.href=url; link.download=`zma-backup-${new Date().toISOString().slice(0,10)}.json`; link.click(); }}>Download backup</button></div><div className="card"><h2>Activity log</h2>{(state.log || []).length ? state.log.map((entry) => <div className="mut" key={entry}>{entry}</div>) : <p className="mut">No changes yet.</p>}</div></>}
  </>;
}

function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const endpoint = mode === "register" ? "/api/register" : "/api/login";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Authentication failed.");
      sessionStorage.setItem("zma_tok", result.token);
      onAuthenticated(result.user);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not authenticate.");
    } finally {
      setSubmitting(false);
    }
  }

  return <section className="auth-card card">
    <p className="eyebrow">STAFF PORTAL</p>
    <h1>{mode === "register" ? "Create your teacher account" : "Welcome back"}</h1>
    <p className="mut">{mode === "register" ? "Teacher accounts only. Your timetable access is assigned by an administrator." : "Sign in to open your role-specific dashboard."}</p>
    <div className="auth-tabs">
      <button className={`btn ${mode === "login" ? "pri" : ""}`} onClick={() => { setMode("login"); setError(""); }}>Sign in</button>
      <button className={`btn ${mode === "register" ? "pri" : ""}`} onClick={() => { setMode("register"); setError(""); }}>Register as teacher</button>
    </div>
    <form onSubmit={submit}>
      {mode === "register" && <label>Full name<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} required maxLength={120} /></label>}
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label>Password<input type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} required minLength={mode === "register" ? 8 : 1} maxLength={mode === "register" ? 128 : undefined} /></label>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn pri auth-submit" type="submit" disabled={submitting}>{submitting ? "Please wait…" : mode === "register" ? "Create teacher account" : "Sign in"}</button>
    </form>
  </section>;
}

function TeacherPage({ dashboard }) {
  const groupedLessons = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"].map(day => ({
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

function App() {
  const [state, setState] = useState(freshState);
  const [auth, setAuth] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [theme, setTheme] = useState(() => localStorage.getItem("zma_theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));

  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.setProperty("--pri", SCHOOL.color); document.title = SCHOOL.name; localStorage.setItem("zma_theme", theme); }, [theme]);

  useEffect(() => {
    const token = sessionStorage.getItem("zma_tok");
    if (!token) {
      setCheckingSession(false);
      return;
    }
    fetch("/api/me", { headers: { Authorization: `Bearer ${token}` } }).then(async response => {
      if (!response.ok) throw new Error("Your session expired. Please sign in again.");
      setAuth(await response.json());
    }).catch(error => {
      sessionStorage.removeItem("zma_tok");
      setPageError(error.message);
    }).finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (!auth) return;
    const token = sessionStorage.getItem("zma_tok");
    if (!token) return;
    setLoading(true);
    setPageError("");
    const endpoint = auth.role === "admin" ? "/api/state" : "/api/teacher/dashboard";
    fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } }).then(async response => {
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401) logout();
        throw new Error(result.error || `Server returned ${response.status}`);
      }
      if (auth.role === "admin") setState(result);
      return result;
    }).then(result => {
      if (auth.role === "teacher") setTeacherDashboard(result);
    }).catch(error => {
      console.error("Could not load dashboard:", error);
      setPageError(error instanceof Error ? error.message : "Could not load dashboard.");
    }).finally(() => setLoading(false));
  }, [auth]);

  const [teacherDashboard, setTeacherDashboard] = useState(null);

  function logout() {
    sessionStorage.removeItem("zma_tok");
    setAuth(null);
    setTeacherDashboard(null);
    setPageError("");
  }

  async function save(next) {
    try {
      const token = sessionStorage.getItem("zma_tok");
      const response = await fetch("/api/state", { method:"PUT", headers:{ "Content-Type":"application/json", Authorization:`Bearer ${token}` }, body:JSON.stringify(next) });
      if (response.status === 401) {
        logout();
        throw new Error("Session expired. Please sign in again.");
      }
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      setPageError("");
    } catch (error) {
      console.error("Could not save timetable state:", error);
      setPageError("Could not save changes to the server.");
    }
  }

  const footer = [SCHOOL.motto, SCHOOL.address, SCHOOL.phone, SCHOOL.email].filter(Boolean).join(" | ");
  return <><Header theme={theme} onTheme={() => setTheme(theme === "dark" ? "light" : "dark")} user={auth} onLogout={logout} />
    <main>{pageError && <p className="notice" role="alert">{pageError}</p>}
      {checkingSession ? <p className="mut">Checking session…</p>
        : !auth ? <AuthPage onAuthenticated={setAuth} />
          : loading ? <p className="mut">Loading dashboard…</p>
            : auth.role === "admin" ? <AdminPage state={state} setState={setState} save={save} />
              : teacherDashboard && <TeacherPage dashboard={teacherDashboard} />}
    </main>
    <footer>{footer}</footer>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
