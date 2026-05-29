import { Client } from 'pg';

export async function ensureDatabaseExists() {
  const dbName = process.env.DB_NAME ?? 'nestjs_sns_sqs';
  const client = new Client({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USERNAME ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'password',
    database: 'postgres',
  });

  await client.connect();
  const { rows } = await client.query(
    `SELECT 1 FROM pg_database WHERE datname = $1`,
    [dbName],
  );
  if (rows.length === 0) {
    await client.query(`CREATE DATABASE "${dbName}"`);
  }
  await client.end();
}
