# karim-erb

> An accounting software in compliance with global system standards, incorporating all types of accounts and international accounting operations.

`karim-erb` is a double-entry accounting platform. This repository contains a
runnable starter: an Express + SQLite JSON API and a React + Vite web client,
organized as npm workspaces.

## Features

- **Chart of accounts** covering the five fundamental account classes (asset,
  liability, equity, revenue, expense) with automatically derived normal
  balances.
- **Double-entry journal entries** with server-side validation that total
  debits equal total credits.
- **Trial balance** report that aggregates all postings and confirms the ledger
  is balanced.

## Tech stack

| Layer    | Technology                          |
| -------- | ----------------------------------- |
| Backend  | Node.js, Express, better-sqlite3    |
| Frontend | React, Vite                         |
| Tooling  | npm workspaces, Node.js test runner |

## Getting started

```bash
npm install        # install all workspace dependencies
npm run dev        # start API (:3001) and web client (:5173) together
```

Then open http://localhost:5173. The web client proxies `/api/*` to the API.

### Individual services

```bash
npm run dev:server   # API only, on http://localhost:3001
npm run dev:client   # web client only, on http://localhost:5173
```

### Tests

```bash
npm test             # runs the backend API test suite
```

## API overview

| Method | Path                          | Description                          |
| ------ | ----------------------------- | ------------------------------------ |
| GET    | `/api/health`                 | Health check                         |
| GET    | `/api/accounts`               | List chart of accounts               |
| POST   | `/api/accounts`               | Create an account                    |
| GET    | `/api/journal-entries`        | List journal entries with their lines |
| POST   | `/api/journal-entries`        | Post a balanced double-entry journal  |
| GET    | `/api/reports/trial-balance`  | Trial balance report                 |

## Configuration

| Variable        | Default                          | Description                     |
| --------------- | -------------------------------- | ------------------------------- |
| `PORT`          | `3001`                           | API port                        |
| `DATABASE_PATH` | `server/data/karim-erb.sqlite`   | SQLite database file location   |
| `API_TARGET`    | `http://localhost:3001`          | API target for the Vite proxy   |

## Cloud Agent environment

`.cursor/environment.json` installs dependencies with `npm install` and starts
the API and web client as long-running terminals, exposing ports `3001` and
`5173`.
