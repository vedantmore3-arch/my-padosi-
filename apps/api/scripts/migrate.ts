import { config } from "dotenv";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env") });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL must be set before running migrations.");
}

const pool = new Pool({ connectionString: databaseUrl, max: 1 });
try {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS padosi_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const migration = "0001_initial.sql";
  const exists = await pool.query(
    "SELECT 1 FROM padosi_migrations WHERE name = $1",
    [migration],
  );
  if (exists.rowCount === 0) {
    const sql = await readFile(
      resolve(process.cwd(), "migrations", migration),
      "utf8",
    );
    await pool.query("BEGIN");
    try {
      await pool.query(sql);
      await pool.query("INSERT INTO padosi_migrations (name) VALUES ($1)", [
        migration,
      ]);
      await pool.query("COMMIT");
    } catch (error) {
      await pool.query("ROLLBACK");
      throw error;
    }
    console.info(`Applied ${migration}`);
  } else {
    console.info(`${migration} already applied`);
  }
} finally {
  await pool.end();
}
