import { useState } from "react";
import { authenticate } from "./auth/authentication";
import LoginPage from "./auth/LoginPage";
import RegisterPage from "./auth/RegisterPage";

export default function AuthPage({ onAuthenticated }) {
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
      await authenticate({ mode, name, email, password, onAuthenticated });
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not authenticate.");
    } finally {
      setSubmitting(false);
    }
  }

  return <section className="auth-card card">
    <p className="eyebrow">STAFF PORTAL</p>
    <div className="auth-tabs">
      <button type="button" className={`btn ${mode === "login" ? "pri" : ""}`} onClick={() => { setMode("login"); setError(""); }}>Sign in</button>
      <button type="button" className={`btn ${mode === "register" ? "pri" : ""}`} onClick={() => { setMode("register"); setError(""); }}>Register as teacher</button>
    </div>
    {mode === "register"
      ? <RegisterPage name={name} setName={setName} email={email} setEmail={setEmail} password={password} setPassword={setPassword} error={error} submitting={submitting} onSubmit={submit} />
      : <LoginPage email={email} setEmail={setEmail} password={password} setPassword={setPassword} error={error} submitting={submitting} onSubmit={submit} />}
  </section>;
}
