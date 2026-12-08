import { authenticate } from '../server/auth.js';
import { withErrorHandling } from '../server/errors.js';

export const GET = withErrorHandling(async (req: Request) => {
  const user = await authenticate(req);
  return Response.json({ user });
});