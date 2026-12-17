import { createContext, useContext } from 'react';
import type { EmployeeProfile } from '../types/database';

export interface AuthContextValue {
  currentUser: EmployeeProfile | null;
  loading: boolean;
  authError: string | null;
  login: (identifier: string, password: string) => Promise<EmployeeProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider');
  }
  return context;
}
