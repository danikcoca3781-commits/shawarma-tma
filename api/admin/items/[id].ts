import { updateMenuItem } from '../../../server/adminMenu.js';
import { requireAdmin } from '../../../server/auth.js';
import { withErrorHandling } from '../../../server/errors.js';
import { parsePositiveIntId, readJsonBody } from '../../../server/http.js';

export const PATCH = withErrorHandling(async (req: Request) => {
  await requireAdmin(req);
  const id = parsePositiveIntId(req, 'Неверный идентификатор блюда');
  const body = await readJsonBody(req);

  const item = await updateMenuItem(id, body);
  return Response.json({ item });
});
