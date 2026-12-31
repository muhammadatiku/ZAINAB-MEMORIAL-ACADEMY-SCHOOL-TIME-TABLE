const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "https://zmak-timetable-remainder.onrender.com/api")
  .replace(/\/+$/, "")
  .replace(/\/api$/i, "");

export function apiFetch(input, options) {
  const url = typeof input === "string" && input.startsWith("/api/")
    ? `${apiBaseUrl}${input}`
    : input;
  return globalThis.fetch(url, options);
}

export async function readApiJson(response) {
  const body = await response.text();
  try {
    return JSON.parse(body);
  } catch {
    const contentType = response.headers.get("content-type") || "unknown content type";
    throw new Error(
      `API returned an invalid JSON response (HTTP ${response.status}, ${contentType}). Check that API_BASE_URL points to the deployed API origin.`,
    );
  }
}
