import type { User } from '@supabase/supabase-js';
import { createContext } from 'react';
import type { ProfileRow } from '../content/types';

export type AuthStatus = 'loading' | 'ready' | 'unconfigured';

export type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  profile: ProfileRow | null;
  signInWithGoogle(redirectPath?: string): Promise<void>;
  signOut(): Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
