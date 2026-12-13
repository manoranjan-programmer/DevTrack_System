import { api } from './api.js';

export async function getCurrentUser() {
  try {
    const response = await api.get('/auth/me');
    return response.data.data.user;
  } catch (error) {
    if (error.response?.status === 401) return null;
    throw error;
  }
}

export async function login(credentials) {
  const response = await api.post('/auth/login', credentials);
  return response.data.data.user;
}

export async function register(details) {
  const response = await api.post('/auth/register', details);
  return response.data.data.user;
}

export async function logout() {
  await api.post('/auth/logout');
}

export async function updateProfile(details) {
  const response = await api.patch('/auth/profile', details);
  return response.data.data.user;
}
