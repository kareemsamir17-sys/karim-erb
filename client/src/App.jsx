import React, { useEffect, useMemo, useState } from "react";
import { api } from "./api.js";

const money = (n) =>
  Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function App() {
  const [health, setHealth] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [entries, setEntries] = useState([]);
  const [trialBalance, setTrialBalance] = useState(null);
  const [error, setError] = useState("");

  async function refresh() {
    try {
      const [acc, ent, tb, h] = await Promise.all([
        api.listAccounts(),
        api.listEntries(),
        api.trialBalance(),
        api.health(),
      ]);
      setAccounts(acc);
      setEntries(ent);
      setTrialBalance(tb);
      setHealth(h);
      setError("");
    } catch (e) {
      setError(e.message);
      setHealth(null);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <>
      <header className="app-header">
        <h1>karim-erb</h1>
        <p>
          An accounting platform built on double-entry bookkeeping, aligned with
          international accounting standards.
        </p>
        <div className="status-pill">
          <span className={`dot ${health ? "ok" : "down"}`} />
          {health ? `API healthy · ${new Date(health.time).toLocaleTimeString()}` : "API unreachable"}
        </div>
        {error && <div className="msg error">{error}</div>}
      </header>

      <div className="grid">
        <JournalEntry accounts={accounts} onPosted={refresh} />
        <ChartOfAccounts accounts={accounts} onCreated={refresh} />
        <TrialBalance trialBalance={trialBalance} onRefresh={refresh} />
        <RecentEntries entries={entries} />
      </div>
    </>
  );
}

function ChartOfAccounts({ accounts, onCreated }) {
  const [form, setForm] = useState({ code: "", name: "", type: "asset" });
  const [msg, setMsg] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    try {
      await api.createAccount(form);
      setForm({ code: "", name: "", type: "asset" });
      setMsg({ type: "success", text: "Account created." });
      onCreated();
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    }
  }

  return (
    <section className="card">
      <h2>Chart of Accounts</h2>
      <form onSubmit={submit}>
        <div className="row">
          <label>
            Code
            <input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="6000"
              required
            />
          </label>
          <label style={{ flex: 2 }}>
            Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Utilities Expense"
              required
            />
          </label>
          <label>
            Type
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
            >
              <option value="asset">Asset</option>
              <option value="liability">Liability</option>
              <option value="equity">Equity</option>
              <option value="revenue">Revenue</option>
              <option value="expense">Expense</option>
            </select>
          </label>
        </div>
        <button type="submit">Add account</button>
      </form>
      {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}

      <table style={{ marginTop: 14 }}>
        <thead>
          <tr>
            <th>Code</th>
            <th>Name</th>
            <th>Type</th>
            <th>Normal</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((a) => (
            <tr key={a.id}>
              <td>{a.code}</td>
              <td>{a.name}</td>
              <td>
                <span className="badge">{a.type}</span>
              </td>
              <td>{a.normal_balance}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function JournalEntry({ accounts, onPosted }) {
  const today = new Date().toISOString().slice(0, 10);
  const emptyLine = () => ({ account_id: "", amount: "", side: "debit" });
  const [date, setDate] = useState(today);
  const [memo, setMemo] = useState("");
  const [lines, setLines] = useState([emptyLine(), emptyLine()]);
  const [msg, setMsg] = useState(null);

  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const l of lines) {
      const amt = Number(l.amount || 0);
      if (l.side === "debit") debit += amt;
      else credit += amt;
    }
    return {
      debit: Math.round(debit * 100) / 100,
      credit: Math.round(credit * 100) / 100,
    };
  }, [lines]);

  const balanced = totals.debit === totals.credit && totals.debit > 0;

  function updateLine(i, patch) {
    setLines(lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }

  async function submit(e) {
    e.preventDefault();
    setMsg(null);
    const payload = {
      date,
      memo,
      lines: lines
        .filter((l) => l.account_id && Number(l.amount) > 0)
        .map((l) => ({
          account_id: Number(l.account_id),
          debit: l.side === "debit" ? Number(l.amount) : 0,
          credit: l.side === "credit" ? Number(l.amount) : 0,
        })),
    };
    try {
      await api.createEntry(payload);
      setMsg({ type: "success", text: "Journal entry posted." });
      setMemo("");
      setLines([emptyLine(), emptyLine()]);
      onPosted();
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    }
  }

  return (
    <section className="card">
      <h2>Post Journal Entry</h2>
      <form onSubmit={submit}>
        <div className="row">
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label style={{ flex: 3 }}>
            Memo
            <input
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="Cash sale to customer"
            />
          </label>
        </div>

        {lines.map((line, i) => (
          <div className="line-row" key={i}>
            <select
              value={line.account_id}
              onChange={(e) => updateLine(i, { account_id: e.target.value })}
            >
              <option value="">Select account…</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} · {a.name}
                </option>
              ))}
            </select>
            <select value={line.side} onChange={(e) => updateLine(i, { side: e.target.value })}>
              <option value="debit">Debit</option>
              <option value="credit">Credit</option>
            </select>
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={line.amount}
              onChange={(e) => updateLine(i, { amount: e.target.value })}
            />
            <button
              type="button"
              className="secondary"
              onClick={() => setLines(lines.length > 2 ? lines.filter((_, idx) => idx !== i) : lines)}
              title="Remove line"
            >
              ×
            </button>
          </div>
        ))}

        <div className="section-actions">
          <button type="button" className="secondary" onClick={() => setLines([...lines, emptyLine()])}>
            + Add line
          </button>
        </div>

        <div className="entry-totals">
          <span>Debits: {money(totals.debit)}</span>
          <span>Credits: {money(totals.credit)}</span>
          <span className={balanced ? "balanced" : "unbalanced"}>
            {balanced ? "● Balanced" : "○ Not balanced"}
          </span>
        </div>

        <button type="submit" disabled={!balanced}>
          Post entry
        </button>
      </form>
      {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
    </section>
  );
}

function TrialBalance({ trialBalance, onRefresh }) {
  return (
    <section className="card">
      <h2>Trial Balance</h2>
      <div className="section-actions">
        <button type="button" className="secondary" onClick={onRefresh}>
          Refresh
        </button>
        {trialBalance && (
          <span className={`badge`} style={{ alignSelf: "center" }}>
            {trialBalance.balanced ? "Balanced" : "Out of balance"}
          </span>
        )}
      </div>
      <table>
        <thead>
          <tr>
            <th>Code</th>
            <th>Account</th>
            <th className="num">Debit</th>
            <th className="num">Credit</th>
          </tr>
        </thead>
        <tbody>
          {trialBalance?.accounts?.length ? (
            trialBalance.accounts.map((a) => (
              <tr key={a.id}>
                <td>{a.code}</td>
                <td>{a.name}</td>
                <td className="num">{a.debit ? money(a.debit) : ""}</td>
                <td className="num">{a.credit ? money(a.credit) : ""}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="4" style={{ color: "var(--muted)" }}>
                No postings yet — post a journal entry to populate the trial balance.
              </td>
            </tr>
          )}
          {trialBalance && (
            <tr className="total-row">
              <td colSpan="2">Total</td>
              <td className="num">{money(trialBalance.totalDebit)}</td>
              <td className="num">{money(trialBalance.totalCredit)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

function RecentEntries({ entries }) {
  return (
    <section className="card full">
      <h2>Recent Journal Entries</h2>
      {entries.length === 0 && (
        <p style={{ color: "var(--muted)" }}>No journal entries recorded yet.</p>
      )}
      {entries.map((e) => (
        <div className="entry" key={e.id}>
          <div className="entry-head">
            <span>
              #{e.id} · {e.date}
            </span>
            <span>{e.memo}</span>
          </div>
          <table>
            <tbody>
              {e.lines.map((l) => (
                <tr key={l.id}>
                  <td>
                    {l.account_code} · {l.account_name}
                  </td>
                  <td className="num">{l.debit ? money(l.debit) : ""}</td>
                  <td className="num">{l.credit ? money(l.credit) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
