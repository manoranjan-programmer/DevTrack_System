import { createContext, useCallback, useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getCurrentUser, login, logout, register, updateProfile } from '../services/authService.js';

const AuthContext = createContext(null);
export const authQueryKey = ['auth', 'current-user'];

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const userQuery = useQuery({
    queryKey: authQueryKey,
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 60_000,
  });

  const signIn = useCallback(async (credentials) => {
    const user = await login(credentials);
    queryClient.setQueryData(authQueryKey, user);
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    return user;
  }, [queryClient]);

  const signUp = useCallback(async (details) => {
    const user = await register(details);
    queryClient.setQueryData(authQueryKey, user);
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    return user;
  }, [queryClient]);

  const signOut = useCallback(async () => {
    try {
      await logout();
    } finally {
      await queryClient.cancelQueries();
      queryClient.setQueryData(authQueryKey, null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
    }
  }, [queryClient]);

  const saveProfile = useCallback(async (details) => {
    const user = await updateProfile(details);
    queryClient.setQueryData(authQueryKey, user);
    return user;
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user: userQuery.data ?? null,
        isLoading: userQuery.isLoading,
        error: userQuery.error,
        signIn,
        signUp,
        signOut,
        saveProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
