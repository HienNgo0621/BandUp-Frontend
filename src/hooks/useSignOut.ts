import { useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';

export function useSignOut() {
  const { logout, logoutPending } = useAuth();
  const navigate = useNavigate();
  return {
    pending: logoutPending ?? false,
    async signOut(onSuccess?: () => void) {
      if (logoutPending) return;
      const result = logout();
      if (result && !(await result).ok) return;
      onSuccess?.();
      navigate('/');
    },
  };
}
