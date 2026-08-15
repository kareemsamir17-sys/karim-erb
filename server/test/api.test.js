import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createDb } from "../src/db.js";
import { createApp } from "../src/app.js";

let server;
let baseUrl;

async function api(path, options) {
  const res = await fetch(baseUrl + path, options);
  const body = res.headers.get("content-type")?.includes("application/json")
    ? await res.json()
    : await res.text();
  return { status: res.status, body };
}

before(async () => {
  const db = createDb(":memory:");
  const app = createApp(db);
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
});

test("health endpoint responds ok", async () => {
  const { status, body } = await api("/api/health");
  assert.equal(status, 200);
  assert.equal(body.status, "ok");
});

test("seeds a default chart of accounts", async () => {
  const { status, body } = await api("/api/accounts");
  assert.equal(status, 200);
  assert.ok(body.length >= 13);
  const cash = body.find((a) => a.code === "1000");
  assert.equal(cash.name, "Cash");
  assert.equal(cash.type, "asset");
  assert.equal(cash.normal_balance, "debit");
});

test("creates a new account with derived normal balance", async () => {
  const { status, body } = await api("/api/accounts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "4200", name: "Interest Income", type: "revenue" }),
  });
  assert.equal(status, 201);
  assert.equal(body.normal_balance, "credit");
});

test("rejects duplicate account codes", async () => {
  const { status } = await api("/api/accounts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "1000", name: "Cash duplicate", type: "asset" }),
  });
  assert.equal(status, 409);
});

test("rejects an unbalanced journal entry", async () => {
  const { status, body } = await api("/api/journal-entries", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      date: "2026-01-01",
      memo: "unbalanced",
      lines: [
        { account_id: 1, debit: 100, credit: 0 },
        { account_id: 9, debit: 0, credit: 50 },
      ],
    }),
  });
  assert.equal(status, 422);
  assert.match(body.error, /not balanced/);
});

test("posts a balanced journal entry and reflects it in the trial balance", async () => {
  // Cash (1000, id 1) debit 1000; Sales Revenue (4000, id 9) credit 1000
  const post = await api("/api/journal-entries", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      date: "2026-01-02",
      memo: "Cash sale",
      lines: [
        { account_id: 1, debit: 1000, credit: 0 },
        { account_id: 9, debit: 0, credit: 1000 },
      ],
    }),
  });
  assert.equal(post.status, 201);
  assert.equal(post.body.lines.length, 2);

  const tb = await api("/api/reports/trial-balance");
  assert.equal(tb.status, 200);
  assert.equal(tb.body.balanced, true);
  assert.equal(tb.body.totalDebit, tb.body.totalCredit);
  const cashRow = tb.body.accounts.find((a) => a.code === "1000");
  assert.equal(cashRow.debit, 1000);
  const salesRow = tb.body.accounts.find((a) => a.code === "4000");
  assert.equal(salesRow.credit, 1000);
});

test("rejects a line with both debit and credit", async () => {
  const { status } = await api("/api/journal-entries", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      date: "2026-01-03",
      lines: [
        { account_id: 1, debit: 10, credit: 10 },
        { account_id: 9, debit: 0, credit: 10 },
      ],
    }),
  });
  assert.equal(status, 400);
});
