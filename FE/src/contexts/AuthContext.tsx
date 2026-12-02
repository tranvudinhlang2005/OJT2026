import {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useRef,
  type ReactNode,
  useCallback,
  useMemo,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { User, UserRole } from '../types/auth';
import { authService } from '../services/authService';
import { authReducer, initialAuthState } from '../reducers/authReducer';

export interface AuthContextValue {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (user: User) => void;
  logout: () => Promise<void>;
  refreshSession: () => Promise<User | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);
  const queryClient = useQueryClient();
  const authVersionRef = useRef(0);

  const refreshSession = useCallback(async (): Promise<User | null> => {
    const version = authVersionRef.current;
    try {
      const currentUser = await authService.getCurrentUser();
      if (authVersionRef.current !== version) return null;
      dispatch({
        type: 'INITIALIZE',
        payload: { user: currentUser },
      });
      return currentUser;
    } catch {
      if (authVersionRef.current !== version) return null;
      dispatch({
        type: 'INITIALIZE',
        payload: { user: null },
      });
      return null;
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const version = authVersionRef.current;
    const initAuth = async () => {
      authService.getCsrfToken();
      let currentUser: User | null = null;
      try {
        currentUser = await authService.getCurrentUser();
      } catch {
        currentUser = null;
      }
      if (!isMounted || authVersionRef.current !== version) return;
      dispatch({
        type: 'INITIALIZE',
        payload: { user: currentUser },
      });
    };

    initAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      authVersionRef.current += 1;
      queryClient.clear();
      dispatch({ type: 'LOGOUT' });
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [queryClient]);

  const login = useCallback(
    (user: User) => {
      authVersionRef.current += 1;
      queryClient.clear();
      dispatch({
        type: 'LOGIN_SUCCESS',
        payload: { user },
      });
    },
    [queryClient]
  );

  const logout = useCallback(async () => {
    authVersionRef.current += 1;
    try {
      await authService.logout();
    } catch {
    } finally {
      queryClient.clear();
      dispatch({ type: 'LOGOUT' });
    }
  }, [queryClient]);

  const value = useMemo(
    () => ({
      user: state.user,
      role: state.user?.role ?? null,
      isAuthenticated: state.isAuthenticated,
      isLoading: state.isLoading,
      login,
      logout,
      refreshSession,
    }),
    [state.user, state.isAuthenticated, state.isLoading, login, logout, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
