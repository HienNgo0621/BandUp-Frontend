import { Outlet } from 'react-router-dom';
import { Feedback } from '../components/ui/Feedback';
import { useOptionalRepositoryAccess } from '../contexts/RepositoryIntegrationContext';

export function ApiIntegrationGate({ feature }: { feature: string }) {
  const access = useOptionalRepositoryAccess();
  if (!access?.apiTransport) return <Outlet />;

  return <section className="public-container public-section">
    <h1>{feature}</h1>
    <Feedback tone="info">{feature} is not integrated in API mode yet.</Feedback>
  </section>;
}
