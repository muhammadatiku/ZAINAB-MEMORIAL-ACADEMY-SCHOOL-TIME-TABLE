import { useState } from "react";
import { SLOTS } from "../data";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function minutes(value) {
  const [h, m] = value.split(":");
  return Number(h) * 60 + Number(m);
}

function weekTable(state, cell) {
  const today = (new Date().getDay() + 6) % 7;
  const date = new Date();
  const now = date.getHours() * 60 + date.getMinutes();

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

export default function AdminDashboard({ state, setState, requestApi }) {
  const [tab, setTab] = useState("periods");
  const [activeClass, setActiveClass] = useState(state.classes[0] || "");
  const [editing, setEditing] = useState(null);
  const [editingCourse, setEditingCourse] = useState(null);
  const [editingClass, setEditingClass] = useState(null);
  const [courseDraft, setCourseDraft] = useState("");
  const [classDraft, setClassDraft] = useState("");
  const [operationBusy, setOperationBusy] = useState(false);
  const [operationError, setOperationError] = useState("");
  const [operationMessage, setOperationMessage] = useState("");
  const [teacherDraft, setTeacherDraft] = useState({ name:"", email:"", subjects:"", classes:"", phone:"" });
  const tabs = [["periods","Periods"],["teachers","Teachers"],["courses","Courses & Classes"],["alerts","Alerts"],["settings","Settings & Log"]];

  function updateTeacherDraft(field, value) { setTeacherDraft((draft) => ({ ...draft, [field]: value })); }
  async function runBackendOperation(action, operation) {
    setOperationError("");
    setOperationMessage("");
    setOperationBusy(true);
    try {
      await operation();
      const latest = await requestApi("/api/state");
      const next = {
        ...latest,
        log: [`${new Date().toLocaleString()} — ${action}`, ...(latest.log || [])].slice(0, 80)
      };
      setState(latest);
      await requestApi("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next)
      });
      setState(next);
      setOperationMessage(`${action} successfully.`);
      return true;
    } catch (error) {
      console.error(`${action} failed:`, error);
      setOperationError(error instanceof Error ? error.message : `${action} failed.`);
      return false;
    } finally {
      setOperationBusy(false);
    }
  }

  async function saveState(next, action) {
    return runBackendOperation(action, () => requestApi("/api/state", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next)
    }));
  }

  function resetTeacherDraft() {
    setEditing(null);
    setTeacherDraft({ name:"", email:"", subjects:"", classes:"", phone:"" });
  }
  async function saveTeacher(event) {
    event.preventDefault();
    const teacher = {
      name: teacherDraft.name.trim(),
      email: teacherDraft.email.trim().toLowerCase(),
      subjects: teacherDraft.subjects.split(",").map((item) => item.trim()).filter(Boolean),
      classes: teacherDraft.classes.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean),
      phone: teacherDraft.phone.trim()
    };

    const action = editing ? `Updated teacher ${teacher.name}` : `Added teacher ${teacher.name}`;
    const succeeded = await runBackendOperation(action, () => requestApi(
        editing
          ? `/api/teachers/${encodeURIComponent(editing)}`
          : "/api/teachers",
        {
          method: editing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(teacher)
        }
      ));
    if (succeeded) resetTeacherDraft();
  }
  function editTeacher(teacher) {
    setEditing(teacher.email.toLowerCase());
    setTeacherDraft({
      name: teacher.name,
      email: teacher.email || "",
      subjects: (teacher.subjects || []).join(", "),
      classes: (teacher.classes || []).join(", "),
      phone: teacher.phone || ""
    });
  }
  async function removeTeacher(teacher) {
    if (!confirm(`Remove ${teacher.name}? Their teacher account, if present, will also be deleted.`)) return;
    const succeeded = await runBackendOperation(`Removed teacher ${teacher.name}`, () =>
      requestApi(`/api/teachers/${encodeURIComponent(teacher.email)}`, { method: "DELETE" })
    );
    if (succeeded) {
      if (editing === teacher.email.toLowerCase()) resetTeacherDraft();
    }
  }

  const periodCell = (day, index) => <input value={state.tt[activeClass]?.[day]?.[index] || ""} onChange={(event) => {
    const tt = structuredClone(state.tt);
    if (!tt[activeClass]) tt[activeClass] = [0,1,2,3,4].map((dayIndex) => Array(dayIndex < 4 ? 7 : 6).fill(""));
    tt[activeClass][day][index] = event.target.value; setState({ ...state, tt });
  }} />;

  async function saveTimetable(event) {
    event.preventDefault();
    if (!activeClass) return;
    await saveState(state, `Saved timetable for ${activeClass}`);
  }

  async function saveCourse(event) {
    event.preventDefault();
    const name = courseDraft.trim().toUpperCase();
    if (!name) return;
    const action = editingCourse ? `Renamed course ${editingCourse} to ${name}` : `Added course ${name}`;
    const succeeded = await runBackendOperation(action, () => requestApi(
      editingCourse ? `/api/courses/${encodeURIComponent(editingCourse)}` : "/api/courses",
      {
        method: editingCourse ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      }
    ));
    if (succeeded) {
      setEditingCourse(null);
      setCourseDraft("");
    }
  }

  async function removeCourse(name) {
    if (!confirm(`Delete ${name}? Its timetable entries and teacher assignments will also be removed.`)) return;
    const succeeded = await runBackendOperation(`Deleted course ${name}`, () =>
      requestApi(`/api/courses/${encodeURIComponent(name)}`, { method: "DELETE" })
    );
    if (succeeded && editingCourse === name) {
      setEditingCourse(null);
      setCourseDraft("");
    }
  }

  async function saveClass(event) {
    event.preventDefault();
    const name = classDraft.trim().toUpperCase();
    if (!name) return;
    const action = editingClass ? `Renamed class ${editingClass} to ${name}` : `Added class ${name}`;
    const succeeded = await runBackendOperation(action, () => requestApi(
      editingClass ? `/api/classes/${encodeURIComponent(editingClass)}` : "/api/classes",
      {
        method: editingClass ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name })
      }
    ));
    if (succeeded) {
      if (editingClass === activeClass) setActiveClass(name);
      setEditingClass(null);
      setClassDraft("");
    }
  }

  async function removeClass(name) {
    if (!confirm(`Delete ${name} and its timetable?`)) return;
    const succeeded = await runBackendOperation(`Deleted class ${name}`, () =>
      requestApi(`/api/classes/${encodeURIComponent(name)}`, { method: "DELETE" })
    );
    if (succeeded) {
      if (activeClass === name) setActiveClass(state.classes.find((item) => item !== name) || "");
      if (editingClass === name) {
        setEditingClass(null);
        setClassDraft("");
      }
    }
  }

  async function setStateValue(field, value, label) {
    await saveState({ ...state, [field]: value }, label);
  }

  async function setAlertValue(field, value, label) {
    await saveState({ ...state, alerts: { ...state.alerts, [field]: value } }, label);
  }

  return <><div className="row tabs">{tabs.map(([id, label]) => <button key={id} className={`btn ${tab === id ? "pri" : ""}`} onClick={() => setTab(id)}>{label}</button>)}</div>
    {operationError && <p className="notice err" role="alert">{operationError}</p>}
    {operationMessage && <p className="mut" role="status">{operationMessage}</p>}
    {tab === "periods" && <div className="card"><form onSubmit={saveTimetable}><div className="row"><b>Class</b><select value={activeClass} onChange={(e) => setActiveClass(e.target.value)} disabled={!state.classes.length || operationBusy}>{state.classes.map((name) => <option key={name}>{name}</option>)}</select><button className="btn pri" type="submit" disabled={!activeClass || operationBusy}>{operationBusy ? "Saving…" : "Save timetable"}</button></div></form><p className="mut">Use / for two subjects at the same time.</p>{weekTable(SLOTS.mt, periodCell)}</div>}
    {tab === "teachers" && <div className="card"><h2>Teachers</h2>
      <div className="sc"><table><thead><tr><th>Name</th><th>Email</th><th>Subjects</th><th>Classes</th><th>Phone</th><th></th></tr></thead><tbody>{state.teachers.map((teacher) => <tr key={teacher.email}><td>{teacher.name}</td><td>{teacher.email}</td><td>{(teacher.subjects || []).join(", ")}</td><td>{(teacher.classes || []).join(", ") || "All"}</td><td>{teacher.phone}</td><td><button className="btn" disabled={operationBusy} onClick={() => editTeacher(teacher)}>Edit</button> <button className="btn" disabled={operationBusy} onClick={() => removeTeacher(teacher)}>Remove</button></td></tr>)}</tbody></table></div>
      <h3>{editing !== null ? "Edit teacher" : "Add teacher"}</h3>
      <form onSubmit={saveTeacher}>
        <div className="row"><input placeholder="Name" value={teacherDraft.name} onChange={(e) => updateTeacherDraft("name", e.target.value)} required maxLength={120} /><input type="email" placeholder="Email" value={teacherDraft.email} onChange={(e) => updateTeacherDraft("email", e.target.value)} required disabled={editing !== null} /><input placeholder="Phone" value={teacherDraft.phone} onChange={(e) => updateTeacherDraft("phone", e.target.value)} maxLength={40} /></div>
        <div className="row"><input placeholder="Subjects, e.g. MATHS, PHY" value={teacherDraft.subjects} onChange={(e) => updateTeacherDraft("subjects", e.target.value)} /><input placeholder="Classes (blank = all)" value={teacherDraft.classes} onChange={(e) => updateTeacherDraft("classes", e.target.value)} /><button className="btn pri" type="submit" disabled={operationBusy}>{operationBusy ? "Saving…" : editing !== null ? "Save changes" : "Add teacher"}</button>{editing !== null && <button className="btn" type="button" disabled={operationBusy} onClick={resetTeacherDraft}>Cancel</button>}</div>
      </form>
    </div>}
    {tab === "courses" && <><div className="card"><h2>Courses</h2><form onSubmit={saveCourse}><div className="row"><input placeholder="Course name" value={courseDraft} onChange={(event) => setCourseDraft(event.target.value)} required maxLength={80} /><button className="btn pri" type="submit" disabled={operationBusy}>{operationBusy ? "Saving…" : editingCourse ? "Save course" : "Add course"}</button>{editingCourse && <button className="btn" type="button" disabled={operationBusy} onClick={() => { setEditingCourse(null); setCourseDraft(""); }}>Cancel</button>}</div></form><div className="sc"><table><thead><tr><th>Course</th><th>Actions</th></tr></thead><tbody>{state.courses.map((course) => <tr key={course}><td>{course}</td><td><button className="btn" disabled={operationBusy} onClick={() => { setEditingCourse(course); setCourseDraft(course); }}>Edit</button> <button className="btn" disabled={operationBusy} onClick={() => removeCourse(course)}>Delete</button></td></tr>)}</tbody></table></div></div>
      <div className="card"><h2>Classes</h2><form onSubmit={saveClass}><div className="row"><input placeholder="Class name" value={classDraft} onChange={(event) => setClassDraft(event.target.value)} required maxLength={80} /><button className="btn pri" type="submit" disabled={operationBusy}>{operationBusy ? "Saving…" : editingClass ? "Save class" : "Add class"}</button>{editingClass && <button className="btn" type="button" disabled={operationBusy} onClick={() => { setEditingClass(null); setClassDraft(""); }}>Cancel</button>}</div></form><div className="sc"><table><thead><tr><th>Class</th><th>Actions</th></tr></thead><tbody>{state.classes.map((name) => <tr key={name}><td>{name}</td><td><button className="btn" disabled={operationBusy} onClick={() => { setEditingClass(name); setClassDraft(name); }}>Edit</button> <button className="btn" disabled={operationBusy} onClick={() => removeClass(name)}>Delete</button></td></tr>)}</tbody></table></div></div></>}
    {tab === "alerts" && <div className="card"><h2>Lesson alerts</h2>{[["on","Alerts switched ON for teachers"],["dg","7:00 AM morning digest"],["st","5 minutes before a period starts"],["en","5 minutes before a period ends"]].map(([key, label]) => <label key={key} style={{ display:"block" }}><input type="checkbox" checked={state.alerts[key]} disabled={operationBusy} onChange={(event) => setAlertValue(key, event.target.checked, `Updated alert: ${label}`)} /> {label}</label>)}</div>}
    {tab === "settings" && <><div className="card"><h2>Privacy</h2><label><input type="checkbox" checked={state.showPhone} disabled={operationBusy} onChange={(event) => setStateValue("showPhone", event.target.checked, "Updated teacher phone privacy setting")} /> Include teacher phone numbers in timetable data</label><br /><label><input type="checkbox" checked={state.showEmail} disabled={operationBusy} onChange={(event) => setStateValue("showEmail", event.target.checked, "Updated teacher email privacy setting")} /> Include teacher emails in timetable data</label></div><div className="card"><h2>Backup</h2><button className="btn" onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type:"application/json" })); const link = document.createElement("a"); link.href=url; link.download=`zma-backup-${new Date().toISOString().slice(0,10)}.json`; link.click(); }}>Download backup</button></div><div className="card"><h2>Activity log</h2>{(state.log || []).length ? state.log.map((entry) => <div className="mut" key={entry}>{entry}</div>) : <p className="mut">No changes yet.</p>}</div></>}
  </>;
}
