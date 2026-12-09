import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AppProvider } from './context/AppContext';
import '@fontsource-variable/manrope';
import '@fontsource-variable/lora';
import './index.css';

// Ссылка-приглашение вида /?join=K7M9P2 — запоминаем код до входа/регистрации.
try {
  const code = new URLSearchParams(window.location.search).get('join');
  if (code) {
    localStorage.setItem('pendingJoin', code.toUpperCase().slice(0, 6));
    window.history.replaceState({}, '', window.location.pathname);
  }
} catch {
  /* ignore */
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProvider>
      <App />
    </AppProvider>
  </React.StrictMode>,
);
