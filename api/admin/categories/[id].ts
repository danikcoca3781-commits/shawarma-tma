import { updateCategory } from '../../../server/adminMenu.js';
import { requireAdmin } from '../../../server/auth.js';
import { withErrorHandling } from '../../../server/errors.js';
import { parsePositiveIntId, readJsonBody } from '../../../server/http.js';

export const PATCH = withErrorHandling(async (req: Request) => {
  await requireAdmin(req);
  const id = parsePositiveIntId(req, 'Неверный идентификатор категории');
  const body = await readJsonBody(req);

  const category = await updateCategory(id, body);
  return Response.json({ category });
});
