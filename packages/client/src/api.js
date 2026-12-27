const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export function apiFetch(input, options) {
  const url = typeof input === "string" && input.startsWith("/api/")
    ? `${apiBaseUrl}${input}`
    : input;
  return globalThis.fetch(url, options);
}
