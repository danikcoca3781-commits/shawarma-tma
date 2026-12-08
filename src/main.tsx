import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.tsx';
import './index.css';
import { inTelegram, tg } from './telegram';

async function start() {
  if (import.meta.env.DEV && !inTelegram) {
    const { setupMock } = await import('./dev/mock');
    setupMock();
  }

  tg.ready();
  tg.expand();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </StrictMode>
  );
}

start();