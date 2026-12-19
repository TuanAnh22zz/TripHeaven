
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import authService, { LoginCredentials } from '../services/auth.service';
import { UserRoles } from '../types/user.types';

interface UseAdminAuthReturn {
  loginAdmin: (credentials: LoginCredentials) => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

export const useAdminAuth = (): UseAdminAuthReturn => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  const loginAdmin = async (credentials: LoginCredentials) => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await authService.login(credentials);

      if (response.success && response.data) {
        const { user, accessToken } = response.data;

        if (user && user.role === UserRoles.Admin) {
          localStorage.setItem('admin_token', accessToken);
          const destination: unknown = location.state?.from;
          const next = typeof destination === 'string' && /^\/admin(?:[/?]|$)/.test(destination)
            ? destination : '/admin/dashboard';
          navigate(next, { replace: true });
        } else {
         
          throw new Error('Tài khoản của bạn không có quyền truy cập.');
        }
      } else {
        throw new Error(response.message || 'Login failed.');
      }
    } catch (err: any) {
      const message = err.response?.data?.message || err.message;
      const errorMessage = Array.isArray(message) ? message.join(' · ') : message || 'Không thể đăng nhập.';
      setError(errorMessage);
      throw new Error(errorMessage); 
    } finally {
      setIsLoading(false);
    }
  };

  return { loginAdmin, isLoading, error };
};