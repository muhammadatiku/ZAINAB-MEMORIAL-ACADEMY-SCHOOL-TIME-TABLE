import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { SCHOOL, CLASSES as INITIAL_CLASSES } from "./data";
import { apiFetch as fetch, readApiJson } from "./api";
import AdminDashboard from "./components/AdminDashboard";
import AuthPage from "./components/AuthPage";
import Header from "./components/Header";
import TeacherDashboard from "./components/TeacherDashboard";
import "./style.css";

function freshState() {
  const tt = {};
  INITIAL_CLASSES.forEach((name) => {
    tt[name] = [0, 1, 2, 3, 4].map((day) =>
      Array(day < 4 ? 7 : 6).fill("")
    );
  });
  return { tt, classes: [...INITIAL_CLASSES], teachers: [], showPhone: true, showEmail: true, courses: [], log: [], alerts: { on: false, dg: true, st: true, en: true } };
}

function App() {
  const [state, setState] = useState(freshState);
  const [auth, setAuth] = useState(null);
  const [teacherDashboard, setTeacherDashboard] = useState(null);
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
      setAuth(await readApiJson(response));
    }).catch(error => {
      sessionStorage.removeItem("zma_tok");
      setPageError(error.message);
    }).finally(() => setCheckingSession(false));
  }, []);

  function logout() {
    sessionStorage.removeItem("zma_tok");
    setAuth(null);
    setTeacherDashboard(null);
    setPageError("");
  }

  useEffect(() => {
    if (!auth) return;
    const token = sessionStorage.getItem("zma_tok");
    if (!token) return;
    setLoading(true);
    setPageError("");
    const endpoint = auth.role === "admin" ? "/api/state" : "/api/teacher/dashboard";
    fetch(endpoint, { headers: { Authorization: `Bearer ${token}` } }).then(async response => {
      const result = await readApiJson(response);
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
            : auth.role === "admin" ? <AdminDashboard state={state} setState={setState} save={save} />
              : teacherDashboard && <TeacherDashboard dashboard={teacherDashboard} />}
    </main>
    <footer>{footer}</footer>
  </>;
}

createRoot(document.getElementById("root")).render(<App />);
