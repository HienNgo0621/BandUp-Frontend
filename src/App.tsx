import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './contexts/AuthContext';
import { AppDataProvider } from './contexts/AppDataContext';
import { ApiApp } from './runtime/ApiApp';
import { DevelopmentApp } from './runtime/DevelopmentApp';
import { resolveApplicationRuntime } from './runtime/developmentMode';

export default function App() {
  const runtime = resolveApplicationRuntime(import.meta.env.MODE, import.meta.env.DEV, window.location.origin);
  if (runtime === 'api') return <ApiApp baseUrl={import.meta.env.VITE_API_BASE_URL ?? '/api/v1'} />;
  if (runtime === 'mock') return <DevelopmentApp/>;
  if (runtime === 'blocked') return <main role="alert" style={{ padding: 24 }}><h1>Application unavailable</h1><p>This build is configured for local mock development only. Open the supported local address. A production API provider has not been configured.</p></main>;
  return (
    <ToastProvider>
      <AppDataProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </AppDataProvider>
    </ToastProvider>
  );
}
