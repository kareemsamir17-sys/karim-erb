import express from "express";
import cors from "cors";
import { ACCOUNT_TYPES, NORMAL_BALANCE } from "./db.js";

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function createApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // --- Chart of accounts ---
  app.get("/api/accounts", (_req, res) => {
    const accounts = db
      .prepare("SELECT id, code, name, type, normal_balance FROM accounts ORDER BY code")
      .all();
    res.json(accounts);
  });

  app.post("/api/accounts", (req, res) => {
    const { code, name, type } = req.body ?? {};
    if (!code || !name || !type) {
      return res.status(400).json({ error: "code, name and type are required" });
    }
    if (!ACCOUNT_TYPES.includes(type)) {
      return res
        .status(400)
        .json({ error: `type must be one of: ${ACCOUNT_TYPES.join(", ")}` });
    }
    try {
      const info = db
        .prepare(
          "INSERT INTO accounts (code, name, type, normal_balance) VALUES (?, ?, ?, ?)"
        )
        .run(String(code), String(name), type, NORMAL_BALANCE[type]);
      const account = db
        .prepare("SELECT id, code, name, type, normal_balance FROM accounts WHERE id = ?")
        .get(info.lastInsertRowid);
      res.status(201).json(account);
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) {
        return res.status(409).json({ error: `account code '${code}' already exists` });
      }
      throw err;
    }
  });

  // --- Journal entries (double-entry) ---
  app.get("/api/journal-entries", (_req, res) => {
    const entries = db
      .prepare("SELECT id, date, memo, created_at FROM journal_entries ORDER BY date DESC, id DESC")
      .all();
    const linesStmt = db.prepare(
      `SELECT l.id, l.account_id, a.code AS account_code, a.name AS account_name,
              l.debit, l.credit
       FROM journal_lines l JOIN accounts a ON a.id = l.account_id
       WHERE l.entry_id = ? ORDER BY l.id`
    );
    res.json(entries.map((e) => ({ ...e, lines: linesStmt.all(e.id) })));
  });

  app.post("/api/journal-entries", (req, res) => {
    const { date, memo = "", lines } = req.body ?? {};
    if (!date) return res.status(400).json({ error: "date is required" });
    if (!Array.isArray(lines) || lines.length < 2) {
      return res.status(400).json({ error: "at least two journal lines are required" });
    }

    let totalDebit = 0;
    let totalCredit = 0;
    for (const line of lines) {
      const debit = Number(line.debit ?? 0);
      const credit = Number(line.credit ?? 0);
      if (Number.isNaN(debit) || Number.isNaN(credit) || debit < 0 || credit < 0) {
        return res.status(400).json({ error: "debit and credit must be non-negative numbers" });
      }
      if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
        return res
          .status(400)
          .json({ error: "each line must have exactly one of debit or credit" });
      }
      const exists = db.prepare("SELECT 1 FROM accounts WHERE id = ?").get(line.account_id);
      if (!exists) {
        return res.status(400).json({ error: `unknown account_id: ${line.account_id}` });
      }
      totalDebit += debit;
      totalCredit += credit;
    }

    totalDebit = round2(totalDebit);
    totalCredit = round2(totalCredit);
    if (totalDebit !== totalCredit) {
      return res.status(422).json({
        error: "entry is not balanced: total debits must equal total credits",
        totalDebit,
        totalCredit,
      });
    }

    const tx = db.transaction(() => {
      const info = db
        .prepare("INSERT INTO journal_entries (date, memo) VALUES (?, ?)")
        .run(String(date), String(memo));
      const entryId = info.lastInsertRowid;
      const insertLine = db.prepare(
        "INSERT INTO journal_lines (entry_id, account_id, debit, credit) VALUES (?, ?, ?, ?)"
      );
      for (const line of lines) {
        insertLine.run(entryId, line.account_id, round2(Number(line.debit ?? 0)), round2(Number(line.credit ?? 0)));
      }
      return entryId;
    });

    const entryId = tx();
    const entry = db
      .prepare("SELECT id, date, memo, created_at FROM journal_entries WHERE id = ?")
      .get(entryId);
    const entryLines = db
      .prepare(
        `SELECT l.id, l.account_id, a.code AS account_code, a.name AS account_name,
                l.debit, l.credit
         FROM journal_lines l JOIN accounts a ON a.id = l.account_id
         WHERE l.entry_id = ? ORDER BY l.id`
      )
      .all(entryId);
    res.status(201).json({ ...entry, lines: entryLines });
  });

  // --- Reports ---
  app.get("/api/reports/trial-balance", (_req, res) => {
    const rows = db
      .prepare(
        `SELECT a.id, a.code, a.name, a.type, a.normal_balance,
                COALESCE(SUM(l.debit), 0) AS total_debit,
                COALESCE(SUM(l.credit), 0) AS total_credit
         FROM accounts a
         LEFT JOIN journal_lines l ON l.account_id = a.id
         GROUP BY a.id
         ORDER BY a.code`
      )
      .all();

    let totalDebit = 0;
    let totalCredit = 0;
    const accounts = rows
      .map((r) => {
        const net = round2(r.total_debit - r.total_credit);
        const debit = net > 0 ? net : 0;
        const credit = net < 0 ? round2(-net) : 0;
        totalDebit += debit;
        totalCredit += credit;
        return {
          id: r.id,
          code: r.code,
          name: r.name,
          type: r.type,
          debit,
          credit,
        };
      })
      .filter((r) => r.debit !== 0 || r.credit !== 0);

    res.json({
      accounts,
      totalDebit: round2(totalDebit),
      totalCredit: round2(totalCredit),
      balanced: round2(totalDebit) === round2(totalCredit),
    });
  });

  return app;
}
