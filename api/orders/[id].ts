import { authenticate } from '../../server/auth.js';
import { withErrorHandling } from '../../server/errors.js';
import { parsePositiveIntId, readJsonBody } from '../../server/http.js';
import { getOrderById, updateOrderStatus } from '../../server/orders.js';

export const GET = withErrorHandling(async (req: Request) => {
  const user = await authenticate(req);
  const id = parsePositiveIntId(req, 'Неверный номер заказа');

  const order = await getOrderById(id, user);
  return Response.json({ order });
});

export const PATCH = withErrorHandling(async (req: Request) => {
  const user = await authenticate(req);
  const id = parsePositiveIntId(req, 'Неверный номер заказа');
  const body = await readJsonBody(req);

  const order = await updateOrderStatus(id, user, body);
  return Response.json({ order });
});
