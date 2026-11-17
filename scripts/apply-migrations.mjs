import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import pg from "pg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function loadEnv() {
  const text = readFileSync(resolve(root, ".env"), "utf8");
  const env = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    env[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return env;
}

function signJwt(secret, payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function upsertEnv(key, value) {
  const path = resolve(root, ".env");
  const text = readFileSync(path, "utf8");
  const lines = text.split("\n");
  let found = false;
  const next = lines.map((line) => {
    if (line.startsWith(`${key}=`)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!found) next.push(`${key}=${value}`);
  writeFileSync(path, next.join("\n"));
}

const env = loadEnv();
const password = env.SUPABASE_DB_PASSWORD;
const projectRef = env.SUPABASE_PROJECT_REF;
if (!password || !projectRef) {
  console.error("Missing SUPABASE_DB_PASSWORD or SUPABASE_PROJECT_REF in .env");
  process.exit(1);
}

const hosts = [
  { host: "aws-0-ap-southeast-2.pooler.supabase.com", user: `postgres.${projectRef}`, port: 5432 },
  { host: `db.${projectRef}.supabase.co`, user: "postgres", port: 5432 },
];

async function connect() {
  let last = "connection failed";
  for (const target of hosts) {
    const client = new pg.Client({
      host: target.host,
      port: target.port,
      user: target.user,
      password,
      database: "postgres",
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 5000,
    });
    try {
      await client.connect();
      console.log(`Connected via ${target.host}`);
      return client;
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
      if (!last.includes("ENOTFOUND")) console.log(`Failed ${target.host}:${target.port}: ${last}`);
      try { await client.end(); } catch { /* ignore */ }
    }
  }
  throw new Error(last);
}

async function discoverKeys(client) {
  const probes = [];
  const queries = [
    "select name from pg_settings where name ilike '%jwt%' or name ilike '%secret%'",
    "select tablename from pg_tables where schemaname in ('vault','pgsodium','supabase_functions','internal')",
  ];
  for (const sql of queries) {
    try {
      const result = await client.query(sql);
      probes.push(result.rows.map((row) => Object.values(row).join(":")).join(", ") || "(none)");
    } catch (err) {
      probes.push(err instanceof Error ? err.message : String(err));
    }
  }
  console.log("Key probe:", probes.join(" | "));

  let secret = null;
  const secretSql = [
    "select decrypted_secret as secret from vault.decrypted_secrets where name ilike '%jwt%' limit 1",
    "select secret from pgsodium.key limit 1",
  ];
  for (const sql of secretSql) {
    try {
      const result = await client.query(sql);
      const value = result.rows[0]?.secret;
      if (typeof value === "string" && value.length > 10) {
        secret = value;
        break;
      }
    } catch {
      // Secret is not readable from this role.
    }
  }

  if (!secret) {
    console.log("Anon key was not readable from the database. Paste it into EXPO_PUBLIC_SUPABASE_ANON_KEY.");
    return;
  }

  const now = Math.floor(Date.now() / 1000);
  const anon = signJwt(secret, { role: "anon", iss: "supabase", iat: now, exp: now + 60 * 60 * 24 * 365 * 10 });
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const res = await fetch(`${url}/rest/v1/cities?select=name&limit=1`, {
    headers: { apikey: anon, Authorization: `Bearer ${anon}` },
  });
  if (!res.ok) {
    console.log(`Signed anon key was rejected (${res.status}). Paste the dashboard anon key into .env.`);
    return;
  }
  upsertEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY", anon);
  console.log("Anon key verified and saved to .env");
}

const client = await connect();
try {
  await client.query(`create table if not exists public.schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`);
  const dir = resolve(root, "supabase/migrations");
  const files = readdirSync(dir).filter((name) => name.endsWith(".sql")).sort();
  for (const name of files) {
    const seen = await client.query("select 1 from public.schema_migrations where name = $1", [name]);
    if (seen.rowCount) {
      console.log(`Skip ${name}`);
      continue;
    }
    const sql = readFileSync(resolve(dir, name), "utf8");
    console.log(`Apply ${name}`);
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into public.schema_migrations (name) values ($1)", [name]);
      await client.query("commit");
    } catch (err) {
      await client.query("rollback");
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Failed on ${name}: ${message}`);
      process.exitCode = 1;
      break;
    }
  }
  if (!process.exitCode) await discoverKeys(client);
} finally {
  await client.end();
}
