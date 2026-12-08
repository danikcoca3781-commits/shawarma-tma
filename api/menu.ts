import { sql } from '../server/db.js';
import { authenticate } from '../server/auth.js';
import { withErrorHandling } from '../server/errors.js';

export const GET = withErrorHandling(async (req: Request) => {
  await authenticate(req);

  const categories = await sql`
    select
      id,
      slug,
      name,
      sort_order as "sort"
    from categories
    order by sort_order asc, id asc
  `;

  const items = await sql`
    select
      id,
      category_id as "categoryId",
      name,
      description,
      price,
      image_url as "photoUrl",
      is_available as "isAvailable",
      sort_order as "sort"
    from menu_items
    order by sort_order asc, id asc
  `;

  return Response.json({ categories, items });
});