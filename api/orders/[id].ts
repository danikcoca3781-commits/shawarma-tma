const url = new URL(req.url);
const id = Number(url.searchParams.get('id') ?? url.pathname.split('/').pop());
if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Неверный номер заказа');