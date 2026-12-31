import { apiFetch, readApiJson } from "../../api";

export async function authenticate({ mode, name, email, password, onAuthenticated }) {
  const endpoint = mode === "register" ? "/api/register" : "/api/login";
  const response = await apiFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password })
  });
  const result = await readApiJson(response);
  if (!response.ok) throw new Error(result.error || "Authentication failed.");
  sessionStorage.setItem("zma_tok", result.token);
  onAuthenticated(result.user);
}
