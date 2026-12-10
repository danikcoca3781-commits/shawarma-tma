import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api';
import { DishPhoto } from '../components/DishPhoto';
import { hapticLight, hapticSuccess, showAlert } from '../telegram';
import type {
  Category,
  CategoryResponse,
  CreateCategoryPayload,
  CreateMenuItemPayload,
  MenuItem,
  MenuItemResponse,
  MenuResponse,
  UpdateCategoryPayload,
  UpdateMenuItemPayload,
} from '../types';

function isValidHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface ItemFormState {
  categoryId: string;
  name: string;
  price: string;
  description: string;
  photoUrl: string;
  sort: string;
  isAvailable: boolean;
  isHidden: boolean;
}

function emptyItemForm(defaultCategoryId?: number): ItemFormState {
  return {
    categoryId: defaultCategoryId ? String(defaultCategoryId) : '',
    name: '',
    price: '',
    description: '',
    photoUrl: '',
    sort: '0',
    isAvailable: true,
    isHidden: false,
  };
}

function itemToForm(item: MenuItem): ItemFormState {
  return {
    categoryId: String(item.categoryId),
    name: item.name,
    price: String(item.price),
    description: item.description,
    photoUrl: item.photoUrl ?? '',
    sort: String(item.sort),
    isAvailable: item.isAvailable,
    isHidden: item.isHidden,
  };
}

function validateItemForm(form: ItemFormState): string | null {
  const categoryId = Number(form.categoryId);
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return 'Выберите категорию';
  }
  if (!form.name.trim()) {
    return 'Укажите название блюда';
  }
  const price = Number(form.price);
  if (form.price.trim() === '' || !Number.isInteger(price) || price < 0) {
    return 'Цена должна быть целым неотрицательным числом';
  }
  const sort = Number(form.sort);
  if (form.sort.trim() !== '' && !Number.isInteger(sort)) {
    return 'Порядок сортировки должен быть целым числом';
  }
  const trimmedPhoto = form.photoUrl.trim();
  if (trimmedPhoto && !isValidHttpsUrl(trimmedPhoto)) {
    return 'Ссылка на фото должна начинаться с https://';
  }
  return null;
}

export function AdminMenuPage() {
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Новая категория
  const [newCatName, setNewCatName] = useState('');
  const [newCatSort, setNewCatSort] = useState('0');
  const [savingCat, setSavingCat] = useState(false);

  // Редактирование категории
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatSort, setEditCatSort] = useState('0');
  const [busyCatId, setBusyCatId] = useState<number | null>(null);

  // Новое блюдо
  const [newItem, setNewItem] = useState<ItemFormState>(() => emptyItemForm());
  const [savingNewItem, setSavingNewItem] = useState(false);

  // Редактирование блюда
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editItem, setEditItem] = useState<ItemFormState>(() => emptyItemForm());
  const [busyItemId, setBusyItemId] = useState<number | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let alive = true;

    apiFetch<MenuResponse>('/api/menu?all=1')
      .then((data) => {
        if (!alive) return;
        setMenu(data);
        setError(null);
        setNewItem((prev) =>
          prev.categoryId || data.categories.length === 0
            ? prev
            : { ...prev, categoryId: String(data.categories[0].id) }
        );
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Не удалось загрузить меню');
      })
      .finally(() => {
        if (!alive) return;
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const sortedCategories = useMemo(
    () =>
      [...(menu?.categories ?? [])].sort((a, b) => a.sort - b.sort || a.id - b.id),
    [menu?.categories]
  );

  const sortedItems = useMemo(
    () => [...(menu?.items ?? [])].sort((a, b) => a.sort - b.sort || a.id - b.id),
    [menu?.items]
  );

  const categoryNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const cat of sortedCategories) {
      map.set(cat.id, cat.name);
    }
    return map;
  }, [sortedCategories]);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCatName.trim();
    const sort = newCatSort.trim() === '' ? 0 : Number(newCatSort);

    if (!name) {
      showAlert('Укажите название категории');
      return;
    }
    if (!Number.isInteger(sort)) {
      showAlert('Порядок сортировки должен быть целым числом');
      return;
    }

    setSavingCat(true);
    try {
      const payload: CreateCategoryPayload = { name, sort };
      const res = await apiFetch<CategoryResponse>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setMenu((prev) =>
        prev
          ? { ...prev, categories: [...prev.categories, res.category] }
          : { categories: [res.category], items: [] }
      );
      setNewCatName('');
      setNewCatSort('0');
      setNewItem((prev) =>
        prev.categoryId ? prev : { ...prev, categoryId: String(res.category.id) }
      );
      hapticSuccess();
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : 'Не удалось создать категорию');
    } finally {
      setSavingCat(false);
    }
  };

  const startEditCategory = (cat: Category) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatSort(String(cat.sort));
  };

  const patchCategory = async (id: number, payload: UpdateCategoryPayload) => {
    setBusyCatId(id);
    try {
      const res = await apiFetch<CategoryResponse>(`/api/admin/categories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setMenu((prev) =>
        prev
          ? {
              ...prev,
              categories: prev.categories.map((c) => (c.id === id ? res.category : c)),
            }
          : prev
      );
      hapticLight();
      return true;
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : 'Не удалось обновить категорию');
      return false;
    } finally {
      setBusyCatId(null);
    }
  };

  const handleSaveCategory = async (id: number) => {
    const name = editCatName.trim();
    const sort = editCatSort.trim() === '' ? 0 : Number(editCatSort);
    if (!name) {
      showAlert('Укажите название категории');
      return;
    }
    if (!Number.isInteger(sort)) {
      showAlert('Порядок сортировки должен быть целым числом');
      return;
    }

    const ok = await patchCategory(id, { name, sort });
    if (ok) {
      setEditingCatId(null);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateItemForm(newItem);
    if (validationError) {
      showAlert(validationError);
      return;
    }

    setSavingNewItem(true);
    try {
      const payload: CreateMenuItemPayload = {
        categoryId: Number(newItem.categoryId),
        name: newItem.name.trim(),
        price: Number(newItem.price),
        description: newItem.description.trim(),
        photoUrl: newItem.photoUrl.trim() || null,
        sort: newItem.sort.trim() === '' ? 0 : Number(newItem.sort),
        isAvailable: newItem.isAvailable,
      };

      const res = await apiFetch<MenuItemResponse>('/api/admin/items', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setMenu((prev) =>
        prev
          ? { ...prev, items: [...prev.items, res.item] }
          : { categories: [], items: [res.item] }
      );
      setNewItem(emptyItemForm(Number(newItem.categoryId)));
      hapticSuccess();
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : 'Не удалось создать блюдо');
    } finally {
      setSavingNewItem(false);
    }
  };

  const patchItem = async (id: number, payload: UpdateMenuItemPayload) => {
    setBusyItemId(id);
    try {
      const res = await apiFetch<MenuItemResponse>(`/api/admin/items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setMenu((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) => (item.id === id ? res.item : item)),
            }
          : prev
      );
      hapticLight();
      return true;
    } catch (err: unknown) {
      showAlert(err instanceof Error ? err.message : 'Не удалось обновить блюдо');
      return false;
    } finally {
      setBusyItemId(null);
    }
  };

  const handleSaveEditItem = async (id: number) => {
    const validationError = validateItemForm(editItem);
    if (validationError) {
      showAlert(validationError);
      return;
    }

    const ok = await patchItem(id, {
      categoryId: Number(editItem.categoryId),
      name: editItem.name.trim(),
      price: Number(editItem.price),
      description: editItem.description.trim(),
      photoUrl: editItem.photoUrl.trim() || null,
      sort: editItem.sort.trim() === '' ? 0 : Number(editItem.sort),
      isAvailable: editItem.isAvailable,
      isHidden: editItem.isHidden,
    });

    if (ok) {
      setEditingItemId(null);
    }
  };

  if (loading && !menu) {
    return <p className="status-msg">Загрузка редактора меню...</p>;
  }

  if (error && !menu) {
    return (
      <div className="error-box">
        <p>{error}</p>
        <button type="button" className="btn" onClick={reload}>
          Повторить
        </button>
      </div>
    );
  }

  return (
    <section className="page admin-menu-page">
      <div className="admin-head">
        <h2 className="section-title">Редактор меню</h2>
        <button type="button" className="btn btn--secondary btn--sm" onClick={reload}>
          Обновить
        </button>
      </div>

      {/* Категории */}
      <div className="admin-section">
        <h3 className="admin-subtitle">Категории</h3>

        <form className="admin-form" onSubmit={(e) => void handleCreateCategory(e)}>
          <div className="admin-form__row">
            <input
              type="text"
              className="field__input"
              placeholder="Название категории"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
            />
            <input
              type="number"
              className="field__input admin-sort-input"
              placeholder="Сорт."
              aria-label="Порядок сортировки категории"
              value={newCatSort}
              onChange={(e) => setNewCatSort(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn--primary" disabled={savingCat}>
            {savingCat ? 'Добавление...' : '+ Добавить категорию'}
          </button>
        </form>

        <ul className="admin-list">
          {sortedCategories.map((cat) => {
            const isEditing = editingCatId === cat.id;
            const isBusy = busyCatId === cat.id;

            return (
              <li
                key={cat.id}
                className={`admin-card ${cat.isHidden ? 'admin-card--hidden' : ''}`}
              >
                {isEditing ? (
                  <div className="admin-form">
                    <div className="admin-form__row">
                      <input
                        type="text"
                        className="field__input"
                        value={editCatName}
                        onChange={(e) => setEditCatName(e.target.value)}
                      />
                      <input
                        type="number"
                        className="field__input admin-sort-input"
                        value={editCatSort}
                        onChange={(e) => setEditCatSort(e.target.value)}
                      />
                    </div>
                    <div className="admin-card__actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={isBusy}
                        onClick={() => void handleSaveCategory(cat.id)}
                      >
                        Сохранить
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => setEditingCatId(null)}
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="admin-cat-row">
                    <div>
                      <strong>{cat.name}</strong>{' '}
                      <span className="hint-text">#{cat.sort}</span>
                      {cat.isHidden && <span className="badge-hidden">Скрыта</span>}
                    </div>
                    <div className="admin-card__actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => startEditCategory(cat)}
                      >
                        Изменить
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => void patchCategory(cat.id, { isHidden: !cat.isHidden })}
                      >
                        {cat.isHidden ? 'Показать' : 'Скрыть'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {/* Новое блюдо */}
      <div className="admin-section">
        <h3 className="admin-subtitle">Новое блюдо</h3>

        {sortedCategories.length === 0 ? (
          <p className="hint-text">Сначала создайте хотя бы одну категорию.</p>
        ) : (
          <form className="admin-form" onSubmit={(e) => void handleCreateItem(e)}>
            <label className="field">
              <span className="field__label">Категория</span>
              <select
                className="field__input"
                value={newItem.categoryId}
                onChange={(e) => setNewItem((p) => ({ ...p, categoryId: e.target.value }))}
              >
                {sortedCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                    {cat.isHidden ? ' (скрыта)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span className="field__label">Название *</span>
              <input
                type="text"
                className="field__input"
                placeholder="Например, Шаурма фирменная"
                value={newItem.name}
                onChange={(e) => setNewItem((p) => ({ ...p, name: e.target.value }))}
              />
            </label>

            <div className="admin-form__row">
              <label className="field admin-grow">
                <span className="field__label">Цена (₽) *</span>
                <input
                  type="number"
                  min={0}
                  step={1}
                  className="field__input"
                  placeholder="250"
                  value={newItem.price}
                  onChange={(e) => setNewItem((p) => ({ ...p, price: e.target.value }))}
                />
              </label>

              <label className="field admin-sort-field">
                <span className="field__label">Сорт.</span>
                <input
                  type="number"
                  step={1}
                  className="field__input"
                  value={newItem.sort}
                  onChange={(e) => setNewItem((p) => ({ ...p, sort: e.target.value }))}
                />
              </label>
            </div>

            <label className="field">
              <span className="field__label">Описание</span>
              <textarea
                rows={2}
                className="field__input field__textarea"
                placeholder="Состав, вес, соус..."
                value={newItem.description}
                onChange={(e) => setNewItem((p) => ({ ...p, description: e.target.value }))}
              />
            </label>

            <label className="field">
              <span className="field__label">Ссылка на фото (https://)</span>
              <input
                type="url"
                className="field__input"
                placeholder="https://example.com/photo.jpg"
                value={newItem.photoUrl}
                onChange={(e) => setNewItem((p) => ({ ...p, photoUrl: e.target.value }))}
              />
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={newItem.isAvailable}
                onChange={(e) =>
                  setNewItem((p) => ({ ...p, isAvailable: e.target.checked }))
                }
              />
              <span>В наличии</span>
            </label>

            <button type="submit" className="btn btn--primary" disabled={savingNewItem}>
              {savingNewItem ? 'Создание...' : '+ Добавить блюдо'}
            </button>
          </form>
        )}
      </div>

      {/* Список блюд */}
      <div className="admin-section">
        <h3 className="admin-subtitle">Блюда ({sortedItems.length})</h3>

        <ul className="admin-list">
          {sortedItems.map((item) => {
            const isEditing = editingItemId === item.id;
            const isBusy = busyItemId === item.id;

            return (
              <li
                key={item.id}
                className={`admin-card ${item.isHidden ? 'admin-card--hidden' : ''}`}
              >
                {isEditing ? (
                  <div className="admin-form">
                    <label className="field">
                      <span className="field__label">Категория</span>
                      <select
                        className="field__input"
                        value={editItem.categoryId}
                        onChange={(e) =>
                          setEditItem((p) => ({ ...p, categoryId: e.target.value }))
                        }
                      >
                        {sortedCategories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="field">
                      <span className="field__label">Название *</span>
                      <input
                        type="text"
                        className="field__input"
                        value={editItem.name}
                        onChange={(e) =>
                          setEditItem((p) => ({ ...p, name: e.target.value }))
                        }
                      />
                    </label>

                    <div className="admin-form__row">
                      <label className="field admin-grow">
                        <span className="field__label">Цена (₽) *</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          className="field__input"
                          value={editItem.price}
                          onChange={(e) =>
                            setEditItem((p) => ({ ...p, price: e.target.value }))
                          }
                        />
                      </label>

                      <label className="field admin-sort-field">
                        <span className="field__label">Сорт.</span>
                        <input
                          type="number"
                          step={1}
                          className="field__input"
                          value={editItem.sort}
                          onChange={(e) =>
                            setEditItem((p) => ({ ...p, sort: e.target.value }))
                          }
                        />
                      </label>
                    </div>

                    <label className="field">
                      <span className="field__label">Описание</span>
                      <textarea
                        rows={2}
                        className="field__input field__textarea"
                        value={editItem.description}
                        onChange={(e) =>
                          setEditItem((p) => ({ ...p, description: e.target.value }))
                        }
                      />
                    </label>

                    <label className="field">
                      <span className="field__label">Ссылка на фото (https://)</span>
                      <input
                        type="url"
                        className="field__input"
                        placeholder="https://example.com/photo.jpg"
                        value={editItem.photoUrl}
                        onChange={(e) =>
                          setEditItem((p) => ({ ...p, photoUrl: e.target.value }))
                        }
                      />
                    </label>

                    <div className="admin-checkboxes">
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={editItem.isAvailable}
                          onChange={(e) =>
                            setEditItem((p) => ({ ...p, isAvailable: e.target.checked }))
                          }
                        />
                        <span>В наличии</span>
                      </label>

                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={editItem.isHidden}
                          onChange={(e) =>
                            setEditItem((p) => ({ ...p, isHidden: e.target.checked }))
                          }
                        />
                        <span>Скрыто</span>
                      </label>
                    </div>

                    <div className="admin-card__actions">
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        disabled={isBusy}
                        onClick={() => void handleSaveEditItem(item.id)}
                      >
                        Сохранить
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => setEditingItemId(null)}
                      >
                        Отмена
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="admin-item-view">
                    <div className="admin-item-view__head">
                      {item.photoUrl && (
                        <div className="admin-item-thumb">
                          <DishPhoto src={item.photoUrl} alt={item.name} />
                        </div>
                      )}
                      <div className="admin-item-view__info">
                        <div className="admin-item-view__title">
                          <strong>{item.name}</strong>
                          <strong>{item.price} ₽</strong>
                        </div>
                        <div className="hint-text">
                          {categoryNameById.get(item.categoryId) ?? 'Без категории'} · #
                          {item.sort}
                        </div>
                        {item.description && (
                          <p className="admin-item-view__desc">{item.description}</p>
                        )}
                        <div className="admin-badges">
                          {!item.isAvailable && (
                            <span className="badge-unavailable">Нет в наличии</span>
                          )}
                          {item.isHidden && <span className="badge-hidden">Скрыто</span>}
                        </div>
                      </div>
                    </div>

                    <div className="admin-card__actions">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() => {
                          setEditingItemId(item.id);
                          setEditItem(itemToForm(item));
                        }}
                      >
                        Редактировать
                      </button>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={isBusy}
                        onClick={() =>
                          void patchItem(item.id, { isAvailable: !item.isAvailable })
                        }
                      >
                        {item.isAvailable ? 'Нет в наличии' : 'В наличии'}
                      </button>
                      <button
                        type="button"
                        className={`btn btn--sm ${item.isHidden ? 'btn--secondary' : 'btn--danger'}`}
                        disabled={isBusy}
                        onClick={() => void patchItem(item.id, { isHidden: !item.isHidden })}
                      >
                        {item.isHidden ? 'Показать' : 'Удалить'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
