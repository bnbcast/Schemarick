import React from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL || '/';
  window.addEventListener('load', () =>
    navigator.serviceWorker.register(base + 'sw.js', { scope: base })
      .catch((err) => console.warn('[schemarick] SW registration failed', err)));
}
