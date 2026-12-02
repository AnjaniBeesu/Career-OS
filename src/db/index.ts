import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      ...(process.env.SQL_DATABASE_URL
        ? { connectionString: process.env.SQL_DATABASE_URL }
        : {
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
          }),
      max: Math.max(1, Number(process.env.SQL_POOL_MAX || 10)),
      idleTimeoutMillis: Math.max(1000, Number(process.env.SQL_POOL_IDLE_TIMEOUT_MS || 30000)),
      connectionTimeoutMillis: Math.max(1000, Number(process.env.SQL_POOL_CONNECTION_TIMEOUT_MS || 15000)),
      maxLifetimeSeconds: Math.max(60, Number(process.env.SQL_POOL_MAX_LIFETIME_SECONDS || 1800)),
      keepAlive: true,
      allowExitOnIdle: process.env.NODE_ENV === 'test',
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
