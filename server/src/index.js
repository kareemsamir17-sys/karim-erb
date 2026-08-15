import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createDb } from "./db.js";
import { createApp } from "./app.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const DATABASE_PATH =
  process.env.DATABASE_PATH || join(__dirname, "..", "data", "karim-erb.sqlite");

const db = createDb(DATABASE_PATH);
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`karim-erb API listening on http://localhost:${PORT}`);
  console.log(`  database: ${DATABASE_PATH}`);
});
