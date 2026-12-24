import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ConvexReactClient } from 'convex/react';
import { StudioProviders } from './auth';
import { ErrorBoundary, startSentry } from './sentry';
import { App } from './App';
import './styles.css';

startSentry();

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      fallback={
        <main className="fallback">
          <h1>That page tore.</h1>
          <p>Your work is saved. Reload to open the notebook again.</p>
          <button onClick={() => window.location.reload()}>Reload</button>
        </main>
      }
    >
      <StudioProviders client={convex}>
        <App />
      </StudioProviders>
    </ErrorBoundary>
  </StrictMode>,
);
