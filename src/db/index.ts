import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

type DB = NeonHttpDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __db?: DB };

function createDb(): DB {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant (voir .env.example)");
  // Neon (production / Vercel) : driver HTTP serverless.
  // Postgres classique (dev local, Docker) : driver node-postgres.
  const useNeonHttp = process.env.DB_DRIVER === "neon" || (/neon\.tech/.test(url) && process.env.DB_DRIVER !== "pg");
  if (useNeonHttp) return drizzleNeon(neon(url), { schema });
  return drizzlePg(new Pool({ connectionString: url, max: 5 }), { schema }) as unknown as DB;
}

export function getDb(): DB {
  if (!globalForDb.__db) globalForDb.__db = createDb();
  return globalForDb.__db;
}

export { schema };
