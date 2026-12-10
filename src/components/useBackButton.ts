import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { inTelegram, tg } from '../telegram';

export function useBackButton(): void {
  const navigate = useNavigate();

  useEffect(() => {
    if (!inTelegram) return;

    const back = () => navigate(-1);
    tg.BackButton.show();
    tg.BackButton.onClick(back);

    return () => {
      tg.BackButton.offClick(back);
      tg.BackButton.hide();
    };
  }, [navigate]);
}
