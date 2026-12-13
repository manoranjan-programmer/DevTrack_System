import { api, clearStoredToken, setStoredToken } from './api.js';

export async function getCurrentUser() {
  try {
    const response = await api.get('/auth/me');
    return response.data.data.user;
  } catch (error) {
    if (error.response?.status === 401) {
      clearStoredToken();
      return null;
    }
    throw error;
  }
}

export async function login(credentials) {
  const response = await api.post('/auth/login', credentials);
  const { user, token } = response.data.data;
  if (token) setStoredToken(token);
  return user;
}

export async function register(details) {
  const response = await api.post('/auth/register', details);
  const { user, token } = response.data.data;
  if (token) setStoredToken(token);
  return user;
}

export async function logout() {
  try {
    await api.post('/auth/logout');
  } finally {
    clearStoredToken();
  }
}

export async function updateProfile(details) {
  const response = await api.patch('/auth/profile', details);
  return response.data.data.user;
}
