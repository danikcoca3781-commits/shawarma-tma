import { HttpError } from './errors.js';

/** Reads and parses a JSON request body, throwing 400 on invalid JSON. */
export async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, 'Некорректный JSON');
  }
}

/** Extracts a positive integer route parameter from query `?id=` or path tail. */
export function parsePositiveIntId(req: Request, errorMessage: string): number {
  const url = new URL(req.url);
  const raw = url.searchParams.get('id') ?? url.pathname.split('/').pop();
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, errorMessage);
  }
  return id;
}
