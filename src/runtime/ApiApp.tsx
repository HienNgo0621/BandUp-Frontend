import { useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from '../app/router';
import { Feedback } from '../components/ui/Feedback';
import { ToastProvider } from '../components/ui/Toast';
import { AuthContext } from '../contexts/AuthContext';
import { RepositoryIntegrationProvider } from '../contexts/RepositoryIntegrationContext';
import { createApiTransport } from '../services/http/apiTransport';
import { createApiRepositoryAccessFactory } from '../services/repositories/provider';
import type { AuthContextValue } from '../types/auth';

const guestAuth: AuthContextValue = {
  user: null,
  role: 'guest',
  isAuthenticated: false,
  login: async () => ({ ok: false, reason: 'unavailable' }),
  logout: () => {},
};

export function ApiApp({ baseUrl }: { baseUrl: string }) {
  const [sessionExpired, setSessionExpired] = useState(false);
  const [connection] = useState(() => {
    const transport = createApiTransport({ baseUrl, onSessionExpired: () => setSessionExpired(true) });
    return transport.ok ? { ok: true as const, createAccess: createApiRepositoryAccessFactory(transport.value) } : transport;
  });

  if (!connection.ok) {
    return <main className="public-container public-section">
      <h1>API configuration error</h1>
      <Feedback tone="error">{connection.error.message}</Feedback>
    </main>;
  }

  return <ToastProvider>
    <AuthContext.Provider value={guestAuth}>
      <RepositoryIntegrationProvider createAccess={connection.createAccess}>
        {sessionExpired && <Feedback tone="info">Your session has expired. You are browsing as a guest.</Feedback>}
        <RouterProvider router={router} />
      </RepositoryIntegrationProvider>
    </AuthContext.Provider>
  </ToastProvider>;
}
