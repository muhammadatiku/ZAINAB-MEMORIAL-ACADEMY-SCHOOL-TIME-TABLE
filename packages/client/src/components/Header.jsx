import { SCHOOL } from "../data";

export default function Header({ theme, onTheme, user, onLogout }) {
  return <header>
    <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Zainab Memorial Academy" />
    <div><b>{SCHOOL.name}</b></div>
    {user && <small>{user.name} · {user.role}</small>}
    {user && <button className="btn" onClick={onLogout}>Sign out</button>}
    <button className="btn mode" onClick={onTheme}>{theme === "dark" ? "☀️ Light" : "🌙 Dark"}</button>
  </header>;
}
