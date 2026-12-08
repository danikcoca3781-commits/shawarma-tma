INSERT INTO categories (slug, name, sort_order)
VALUES
  ('shawarma', 'Шаурма', 1),
  ('snacks', 'Закуски и соусы', 2),
  ('drinks', 'Напитки', 3)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO menu_items (category_id, name, description, price, image_url, is_available, sort_order)
SELECT
  c.id,
  v.name,
  v.description,
  v.price,
  v.image_url,
  v.is_available,
  v.sort_order
FROM (
  VALUES
    ('shawarma', 'Классическая с курицей', 'Куриное филе на гриле, свежие овощи, фирменный чесночный соус в лаваше.', 180, NULL, TRUE, 1),
    ('shawarma', 'Сырная шаурма', 'Сочная курица, моцарелла и сырный соус, обжаренные до хрустящей корочки.', 210, NULL, TRUE, 2),
    ('shawarma', 'Острая чили-шаурма', 'Острый соус халапеньо, маринованный лук, томаты и курица на гриле.', 200, NULL, TRUE, 3),
    ('shawarma', 'Говядина BBQ', 'Томлёная говядина, соус барбекю, картофель фри и зелень.', 250, NULL, FALSE, 4),
    ('snacks', 'Картофель по-деревенски', 'Хрустящие дольки картофеля со специями.', 110, NULL, TRUE, 1),
    ('drinks', 'Айран охлаждённый', 'Классический освежающий напиток, 300 мл.', 70, NULL, TRUE, 1)
) AS v(category_slug, name, description, price, image_url, is_available, sort_order)
JOIN categories c ON c.slug = v.category_slug
WHERE NOT EXISTS (
  SELECT 1 FROM menu_items m WHERE m.name = v.name AND m.category_id = c.id
);