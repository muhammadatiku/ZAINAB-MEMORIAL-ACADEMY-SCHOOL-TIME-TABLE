import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { SCHOOL, CLASSES as INITIAL_CLASSES, SLOTS } from "./data";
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

function Header({ theme, onTheme }) {
  return <header>
    <img src="/logo.png" alt="Zainab Memorial Academy" />
    <div><b>{SCHOOL.name}</b></div>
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
    const tt = structuredClone(state.tt); tt[activeClass][day][index] = event.target.value; setState({ ...state, tt });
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

function App() {
  const [state, setState] = useState(freshState);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState("");
  const [theme, setTheme] = useState(() => localStorage.getItem("zma_theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));

  useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.setProperty("--pri", SCHOOL.color); document.title = SCHOOL.name; localStorage.setItem("zma_theme", theme); }, [theme]);

  useEffect(() => {
    sessionStorage.removeItem("zma_user");
    sessionStorage.removeItem("zma_tok");
    localStorage.removeItem("zma_v1");
    fetch("/api/state").then(async (response) => {
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      setState(await response.json());
    }).catch((error) => {
      console.error("Could not load timetable state:", error);
      setSaveError("Could not load saved timetable data. Changes may not be saved.");
    }).finally(() => setLoading(false));
  }, []);

  async function save(next) {
    try {
      const response = await fetch("/api/state", { method:"PUT", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(next) });
      if (!response.ok) throw new Error(`Server returned ${response.status}`);
      setSaveError("");
    } catch (error) {
      console.error("Could not save timetable state:", error);
      setSaveError("Could not save changes to the server.");
    }
  }

  const footer = [SCHOOL.motto, SCHOOL.address, SCHOOL.phone, SCHOOL.email].filter(Boolean).join(" | ");
  return <><Header theme={theme} onTheme={() => setTheme(theme === "dark" ? "light" : "dark")} />
    <main>{saveError && <p className="notice">{saveError}</p>}{loading ? <p className="mut">Loading timetable…</p> : <AdminPage state={state} setState={setState} save={save} />}</main>
    <footer>{footer}</footer>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
