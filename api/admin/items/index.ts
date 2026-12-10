import { createMenuItem } from '../../../server/adminMenu.js';
import { requireAdmin } from '../../../server/auth.js';
import { withErrorHandling } from '../../../server/errors.js';
import { readJsonBody } from '../../../server/http.js';

export const POST = withErrorHandling(async (req: Request) => {
  await requireAdmin(req);
  const body = await readJsonBody(req);

  const item = await createMenuItem(body);
  return Response.json({ item }, { status: 201 });
});
