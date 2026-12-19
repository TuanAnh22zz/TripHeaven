


import React, { createContext, useState, useEffect, ReactNode, useContext } from 'react';
import authService, { LoginCredentials } from '../services/auth.service';
import { User } from '../types/user.types';
import api from '../services/api';
import { useNavigate } from 'react-router-dom';

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (credentials: LoginCredentials, rememberMe?: boolean) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  setUser: (user: User | null) => void;
  loginWithGoogle: (credential: string, rememberMe?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const clearStoredAuth = () => {
  for (const storage of [localStorage, sessionStorage]) {
    storage.removeItem('token');
    storage.removeItem('user');
  }
};

const storeAuth = (accessToken: string, user: User, rememberMe: boolean) => {
  clearStoredAuth();
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem('token', accessToken);
  storage.setItem('user', JSON.stringify(user));
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  // Khôi phục trạng thái đăng nhập khi reload trang
  useEffect(() => {
    const storage = localStorage.getItem('token') ? localStorage : sessionStorage;
    const savedToken = storage.getItem('token');
    const savedUser = storage.getItem('user');

    if (savedToken && savedUser) {
      try {
        const parsedUser = JSON.parse(savedUser);
        setToken(savedToken);
        setUser(parsedUser);
        api.defaults.headers.common['Authorization'] = `Bearer ${savedToken}`;
      } catch (err) {
        clearStoredAuth();
      }
    }
    setIsLoading(false);
  }, []);

  const login = async (credentials: LoginCredentials, rememberMe = false) => {
    try {
      const response = await authService.login(credentials);

      if (response.success && response.data) {
        const { accessToken, user: loggedInUser } = response.data;

        // Lưu phiên vào localStorage nếu người dùng chọn Remember me,
        // nếu không thì chỉ lưu trong sessionStorage của phiên hiện tại.
        setUser(loggedInUser);
        setToken(accessToken);

        storeAuth(accessToken, loggedInUser, rememberMe);

        // Cấu hình header cho mọi request sau này
        api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;

        // TỰ ĐỘNG VỀ TRANG CHỦ SAU KHI ĐĂNG NHẬP
        navigate('/', { replace: true });
      } else {
        throw new Error(response.message || 'Đăng nhập thất bại');
      }
    } catch (error: any) {
      alert(error.message || 'Đăng nhập thất bại!');
      throw error;
    }
  };

  const loginWithGoogle = async (credential: string, rememberMe = false) => {
  const response = await authService.googleLogin(credential);

  if (!response.success || !response.data) {
    throw new Error(response.message || 'Đăng nhập Google thất bại.');
  }

  const { accessToken, user: loggedInUser } = response.data;

  setUser(loggedInUser);
  setToken(accessToken);
  storeAuth(accessToken, loggedInUser, rememberMe);
  api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;

  navigate('/', { replace: true });
};

  const logout = () => {
    setUser(null);
    setToken(null);
    clearStoredAuth();
    delete api.defaults.headers.common['Authorization'];
    navigate('/login');
  };

  const value = {
    user,
    token,
    login,
    logout,
    isLoading,
    setUser,
    loginWithGoogle,
  };

  return (
    <AuthContext.Provider value={value}>
      {!isLoading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
