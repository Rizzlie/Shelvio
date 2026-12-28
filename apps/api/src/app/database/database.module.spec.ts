import { useTestDatabase } from '@shelvio/api/db/testing';
import type { Pool } from 'pg';
import { type TestApp, startTestApp, testConfig } from '../../testing/test-app';
import { DATABASE_POOL } from './database.module';

describe('the database pool', () => {
  const database = useTestDatabase();
  let api: TestApp;

  beforeAll(async () => {
    api = await startTestApp(testConfig({ DATABASE_URL: database.url }));
  });

  afterAll(async () => {
    await api?.app.close();
  });

  // An unhandled `error` event would fail the run, as it would end the API's process.
  it('survives losing a connection in the middle of a transaction', async () => {
    const client = await api.app.get<Pool>(DATABASE_POOL).connect();
    const ended = new Promise((resolve) => client.once('end', resolve));
    await client.query('BEGIN');
    const { rows } = await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');

    await database.pool.query('SELECT pg_terminate_backend($1)', [rows[0].pid]);
    await ended;

    await expect(client.query('COMMIT')).rejects.toThrow();
    client.release();
    expect((await fetch(`${api.baseUrl}/api/health`)).status).toBe(200);
  });
});
