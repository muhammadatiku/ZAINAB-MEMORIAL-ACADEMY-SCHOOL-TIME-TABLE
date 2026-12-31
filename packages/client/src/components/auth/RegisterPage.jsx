export default function RegisterPage({ name, setName, email, setEmail, password, setPassword, error, submitting, onSubmit }) {
  return <>
    <h1>Create your teacher account</h1>
    <p className="mut">Teacher accounts only. Your timetable access is assigned by an administrator.</p>
    <form onSubmit={onSubmit}>
      <label>Full name<input autoComplete="name" value={name} onChange={event => setName(event.target.value)} required maxLength={120} /></label>
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} required minLength={8} maxLength={128} /></label>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn pri auth-submit" type="submit" disabled={submitting}>{submitting ? "Please wait…" : "Create teacher account"}</button>
    </form>
  </>;
}
