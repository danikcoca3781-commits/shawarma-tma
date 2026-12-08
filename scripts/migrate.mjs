import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Pool } from '@neondatabase/serverless';

const connectionString =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

if (!connectionString) {
  console.error('Не задана переменная DATABASE_URL_UNPOOLED или DATABASE_URL');
  process.exit(1);
}

const migrationsDir = join(process.cwd(), 'db', 'migrations');
const seedFile = join(process.cwd(), 'db', 'seed.sql');
const runSeed = process.argv.includes('--seed');

const pool = new Pool({ connectionString });
const client = await pool.connect();

try {
  await client.query(`
    create table if not exists schema_migrations (
      name       text primary key,
      applied_at timestamptz not null default now()
    )
  `);

  const appliedRes = await client.query(
    'select name from schema_migrations order by name'
  );
  const applied = new Set(appliedRes.rows.map((row) => row.name));

  let files = [];
  try {
    files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();
  } catch (err) {
    if (err && err.code !== 'ENOENT') throw err;
  }

  let appliedCount = 0;

  for (const file of files) {
    if (applied.has(file)) continue;

    const sqlText = await readFile(join(migrationsDir, file), 'utf8');
    await client.query('begin');
    try {
      await client.query(sqlText);
      await client.query(
        'insert into schema_migrations (name) values ($1)',
        [file]
      );
      await client.query('commit');
      appliedCount += 1;
      console.log(`применена ${file}`);
    } catch (err) {
      await client.query('rollback');
      throw err;
    }
  }

  if (appliedCount === 0) {
    console.log('миграции актуальны');
  }

  if (runSeed) {
    const seedSql = await readFile(seedFile, 'utf8');
    await client.query('begin');
    try {
      await client.query(seedSql);
      await client.query('commit');
      console.log('тестовые данные добавлены');
    } catch (err) {
      await client.query('rollback');
      throw err;
    }
  }
} finally {
  client.release();
  await pool.end();
}