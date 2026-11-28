import { randomUUID } from 'crypto';
import { Client } from 'pg';

export const dynamic = 'force-dynamic';

const COLUMNS = `id, message, revision,
  to_char(starts_on, 'YYYY-MM-DD') AS "startsOn",
  to_char(ends_on, 'YYYY-MM-DD') AS "endsOn",
  ((ends_on + 1)::timestamp AT TIME ZONE 'Europe/Belgrade') AS "expiresAt",
  CASE
    WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Belgrade')::date < starts_on THEN 'scheduled'
    WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Belgrade')::date > ends_on THEN 'expired'
    ELSE 'active'
  END AS status`;

async function withDatabase(action) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    await client.query(`CREATE TABLE IF NOT EXISTS obavestenja (
      id BIGSERIAL PRIMARY KEY,
      message TEXT NOT NULL,
      starts_on DATE NOT NULL,
      ends_on DATE NOT NULL CHECK (ends_on >= starts_on),
      revision UUID NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    return await action(client);
  } catch {
    return Response.json({ message: 'Obaveštenja trenutno nisu dostupna. Pokušajte ponovo.' }, { status: 500 });
  } finally {
    await client.end().catch(() => {});
  }
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET(request) {
  const admin = new URL(request.url).searchParams.get('admin') === '1';
  return withDatabase(async (client) => {
    const result = await client.query(`SELECT ${COLUMNS} FROM obavestenja
      ${admin ? '' : "WHERE (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Belgrade')::date BETWEEN starts_on AND ends_on"}
      ORDER BY created_at DESC, id DESC`);
    return Response.json(result.rows, { headers: { 'Cache-Control': 'no-store' } });
  });
}

async function save(request, update) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: 'Neispravni podaci.' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ message: 'Neispravni podaci.' }, { status: 400 });
  }
  const { startsOn, endsOn, id } = body;
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 3000 || !validDate(startsOn) || !validDate(endsOn) || endsOn < startsOn) {
    return Response.json({ message: 'Unesite poruku do 3000 znakova i ispravan period prikazivanja.' }, { status: 400 });
  }
  if (update && !/^\d+$/.test(String(id))) {
    return Response.json({ message: 'Neispravno obaveštenje.' }, { status: 400 });
  }
  return withDatabase(async (client) => {
    const values = [message, startsOn, endsOn, randomUUID()];
    const result = update
      ? await client.query(`UPDATE obavestenja SET message = $1, starts_on = $2, ends_on = $3, revision = $4
          WHERE id = $5 RETURNING ${COLUMNS}`, [...values, id])
      : await client.query(`INSERT INTO obavestenja (message, starts_on, ends_on, revision)
          VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`, values);
    if (!result.rows.length) return Response.json({ message: 'Obaveštenje nije pronađeno.' }, { status: 404 });
    return Response.json(result.rows[0], { status: update ? 200 : 201 });
  });
}

export async function POST(request) {
  return save(request, false);
}

export async function PUT(request) {
  return save(request, true);
}

export async function DELETE(request) {
  let id;
  try {
    ({ id } = await request.json());
  } catch {
    return Response.json({ message: 'Neispravni podaci.' }, { status: 400 });
  }
  if (!/^\d+$/.test(String(id))) return Response.json({ message: 'Neispravno obaveštenje.' }, { status: 400 });
  return withDatabase(async (client) => {
    const result = await client.query('DELETE FROM obavestenja WHERE id = $1 RETURNING id', [id]);
    return Response.json({ deleted: result.rowCount > 0 });
  });
}
