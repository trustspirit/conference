import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";
import { SQLite } from "@hocuspocus/extension-sqlite";
import { createHmac, timingSafeEqual } from "node:crypto";
import postgres from "postgres";

const secret = process.env.HOCUSPOCUS_SECRET;
if (!secret) throw new Error("HOCUSPOCUS_SECRET is required");

// Tokens are issued by the web app (apps/docs/app/collab-token.ts); keep both in sync.
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, encoded payload)).
function verifyCollabToken(token, documentName) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSignature] = parts;
  const expected = createHmac("sha256", secret).update(encodedPayload).digest();
  const actual = Buffer.from(encodedSignature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (payload?.v !== 1 || typeof payload.sub !== "string" || !payload.sub) return null;
  if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) return null;
  if (payload.doc !== documentName) return null;
  return payload;
}

const databaseUrl = process.env.DATABASE_URL;
let persistence;

if (databaseUrl) {
  const sql = postgres(databaseUrl, { ssl: "require", max: 5, prepare: false });
  await sql`CREATE TABLE IF NOT EXISTS hocuspocus_documents (
    name TEXT PRIMARY KEY,
    data BYTEA NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  persistence = new Database({
    fetch: async ({ documentName }) => {
      const rows = await sql`SELECT data FROM hocuspocus_documents WHERE name = ${documentName}`;
      return rows[0]?.data ?? null;
    },
    store: async ({ documentName, state }) => {
      const bytes = Buffer.from(state);
      await sql`INSERT INTO hocuspocus_documents (name, data, updated_at)
        VALUES (${documentName}, ${bytes}, NOW())
        ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`;
    },
  });
} else {
  persistence = new SQLite({ database: process.env.SQLITE_PATH || "/data/loom-docs.sqlite" });
}

const server = new Server({
  port: Number(process.env.PORT || 1234),
  timeout: 30000,
  debounce: 1000,
  maxDebounce: 10000,
  extensions: [persistence],
  async onAuthenticate({ token, documentName }) {
    const payload = verifyCollabToken(token, documentName);
    if (!payload) throw new Error("Not authorized");
    return { userId: payload.sub };
  },
  async onConnect({ documentName }) {
    console.info(JSON.stringify({ event: "connect", documentName, at: new Date().toISOString() }));
  },
});

server.listen();
