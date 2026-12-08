import { sql } from '../server/db.js'; // .js, хотя файл db.ts — так требует ESM в Node

export async function GET() {
  const [row] = await sql`select now() as now, count(*)::int as items from menu_items`;
  return Response.json(row);
}