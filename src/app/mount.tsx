import { type ReactNode, StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './globals.css';

export function mount(page: ReactNode) {
  const root = document.getElementById('root')!;
  const app = <StrictMode>{page}</StrictMode>;
  if (root.hasChildNodes()) hydrateRoot(root, app);
  else createRoot(root).render(app);
}
