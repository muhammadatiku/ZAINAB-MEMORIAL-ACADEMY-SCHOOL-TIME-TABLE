export default function LoginPage({ email, setEmail, password, setPassword, error, submitting, onSubmit }) {
  return <>
    <h1>Welcome back</h1>
    <p className="mut">Sign in to open your role-specific dashboard.</p>
    <form onSubmit={onSubmit}>
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required minLength={1} /></label>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn pri auth-submit" type="submit" disabled={submitting}>{submitting ? "Please wait…" : "Sign in"}</button>
    </form>
  </>;
}
