async function request(path, options) {
  const res = await fetch(path, {
    headers: { "content-type": "application/json" },
    ...options,
  });
  const data = res.headers.get("content-type")?.includes("application/json")
    ? await res.json()
    : await res.text();
  if (!res.ok) {
    const message = data && data.error ? data.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

export const api = {
  health: () => request("/api/health"),
  listAccounts: () => request("/api/accounts"),
  createAccount: (payload) =>
    request("/api/accounts", { method: "POST", body: JSON.stringify(payload) }),
  listEntries: () => request("/api/journal-entries"),
  createEntry: (payload) =>
    request("/api/journal-entries", { method: "POST", body: JSON.stringify(payload) }),
  trialBalance: () => request("/api/reports/trial-balance"),
};
