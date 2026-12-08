import { useEffect, useRef } from 'react';
import { inTelegram, tg } from '../telegram';

export interface MainButtonProps {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
}

export function MainButton({
  text,
  onClick,
  disabled = false,
  loading = false,
}: MainButtonProps) {
  const cb = useRef(onClick);
  cb.current = onClick;

  const isLocked = disabled || loading;

  useEffect(() => {
    if (!inTelegram) return;

    const mb = tg.MainButton;
    const handler = () => cb.current();
    mb.onClick(handler);

    return () => {
      mb.offClick(handler);
      mb.hide();
    };
  }, []);

  useEffect(() => {
    if (!inTelegram) return;

    const mb = tg.MainButton;
    mb.setParams({
      text,
      is_visible: true,
      is_active: !isLocked,
    });

    if (loading) {
      mb.showProgress();
    } else {
      mb.hideProgress();
    }
  }, [text, isLocked, loading]);

  if (inTelegram) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => cb.current()}
      disabled={isLocked}
    >
      {loading ? 'Загрузка...' : text}
    </button>
  );
}