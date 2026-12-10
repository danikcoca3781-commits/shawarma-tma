import { authenticate } from '../../server/auth.js';
import { withErrorHandling } from '../../server/errors.js';
import { readJsonBody } from '../../server/http.js';
import { createOrder, listOrders } from '../../server/orders.js';

export const GET = withErrorHandling(async (req: Request) => {
  const user = await authenticate(req);

  const url = new URL(req.url);
  const scopeAll = url.searchParams.get('scope') === 'all';
  const statusFilter = url.searchParams.get('status') ?? undefined;

  const orders = await listOrders(user, { scopeAll, statusFilter });
  return Response.json({ orders });
});

export const POST = withErrorHandling(async (req: Request) => {
  const user = await authenticate(req);
  const body = await readJsonBody(req);

  const order = await createOrder(user, body);
  return Response.json({ order }, { status: 201 });
});
