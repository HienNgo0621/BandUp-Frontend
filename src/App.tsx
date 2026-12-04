import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './contexts/AuthContext';
import { AppDataProvider } from './contexts/AppDataContext';
import { DevelopmentApp } from './runtime/DevelopmentApp';
import { developmentRequested, developmentOrigin } from './runtime/developmentMode';

export default function App() {
  if (developmentRequested() || developmentOrigin()) return <DevelopmentApp/>;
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
