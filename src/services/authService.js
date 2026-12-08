
import { supabase } from '../supabase.js';

// Get current authenticated session
export const getAuthSession = () => {
  return supabase.auth.getSession();
};

// Listen for authentication changes
export const onAuthStateChange = (callback) => {
  return supabase.auth.onAuthStateChange(callback);
};

// Verify user role
export const fetchUserRole = async (userId) => {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, role')
    .eq('id', userId)
    .single();

  if (error) throw error;

  return data.role === 'admin' ? 'Admin' : 'User';
};

// Login
export const signIn = (email, password) => {
  return supabase.auth.signInWithPassword({ email, password });
};

// Logout
export const signOut = () => {
  return supabase.auth.signOut();
};
