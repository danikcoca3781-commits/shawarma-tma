import { authenticate } from '../server/auth.js';
import { sql } from '../server/db.js';
import { HttpError, withErrorHandling } from '../server/errors.js';

export const GET = withErrorHandling(async (req: Request) => {
  const user = await authenticate(req);
  const url = new URL(req.url);
  const includeAll = url.searchParams.get('all') === '1';

  if (includeAll && !user.isAdmin) {
    throw new HttpError(403, 'Доступ разрешён только оператору');
  }

  const categories = includeAll
    ? await sql`
        select
          id,
          slug,
          name,
          sort_order as "sort",
          is_hidden as "isHidden"
        from categories
        order by sort_order asc, id asc
      `
    : await sql`
        select
          id,
          slug,
          name,
          sort_order as "sort",
          is_hidden as "isHidden"
        from categories
        where is_hidden = false
        order by sort_order asc, id asc
      `;

  const items = includeAll
    ? await sql`
        select
          id,
          category_id as "categoryId",
          name,
          description,
          price,
          image_url as "photoUrl",
          is_available as "isAvailable",
          is_hidden as "isHidden",
          sort_order as "sort"
        from menu_items
        order by sort_order asc, id asc
      `
    : await sql`
        select
          m.id,
          m.category_id as "categoryId",
          m.name,
          m.description,
          m.price,
          m.image_url as "photoUrl",
          m.is_available as "isAvailable",
          m.is_hidden as "isHidden",
          m.sort_order as "sort"
        from menu_items m
        join categories c on c.id = m.category_id
        where m.is_hidden = false and c.is_hidden = false
        order by m.sort_order asc, m.id asc
      `;

  return Response.json({ categories, items });
});
