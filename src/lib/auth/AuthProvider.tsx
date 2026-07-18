import type { Session, User } from '@supabase/supabase-js';
import { createClient } from '@supabase/supabase-js';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Database } from '../content/database.types';
import type { ProfileRow } from '../content/types';
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
} from './authContext';

function createAuthClient() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  return createClient<Database>(url, anonKey);
}

const authClient = createAuthClient();
const postAuthRedirectStorageKey = 'ecomic.postAuthRedirect';

async function getProfile(user: User): Promise<ProfileRow | null> {
  if (!authClient) {
    return null;
  }

  const { data, error } = await authClient
    .from('profiles')
    .select()
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

function postAuthRedirectPath() {
  const destination = window.sessionStorage.getItem(postAuthRedirectStorageKey);
  window.sessionStorage.removeItem(postAuthRedirectStorageKey);

  if (!destination) {
    return null;
  }

  return destination?.startsWith('/') && !destination.startsWith('//')
    ? destination
    : '/admin';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(
    authClient ? 'loading' : 'unconfigured',
  );
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const resolvedProfileUserId = useRef<string | null>(null);

  useEffect(() => {
    if (!authClient) {
      return;
    }

    let active = true;
    let sessionVersion = 0;
    const applySession = async (session: Session | null) => {
      const version = ++sessionVersion;
      const nextUser = session?.user ?? null;
      if (!active) {
        return;
      }

      setUser(nextUser);
      if (!nextUser) {
        resolvedProfileUserId.current = null;
        setProfile(null);
        setStatus('ready');
        return;
      }

      if (resolvedProfileUserId.current === nextUser.id) {
        return;
      }

      setProfile(null);
      setStatus('loading');

      try {
        const nextProfile = await getProfile(nextUser);
        if (active && version === sessionVersion) {
          resolvedProfileUserId.current = nextUser.id;
          setProfile(nextProfile);
        }
      } catch {
        if (active && version === sessionVersion) {
          resolvedProfileUserId.current = nextUser.id;
          setProfile(null);
        }
      } finally {
        if (active && version === sessionVersion) {
          setStatus('ready');
          const destination = postAuthRedirectPath();
          if (destination) {
            window.location.hash = destination;
          }
        }
      }
    };

    void authClient.auth
      .getSession()
      .then(({ data }) => applySession(data.session));
    const { data: subscription } = authClient.auth.onAuthStateChange(
      (_event, session) => {
        window.setTimeout(() => {
          void applySession(session);
        }, 0);
      },
    );

    return () => {
      active = false;
      sessionVersion += 1;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      profile,
      async signInWithGoogle(redirectPath = '/admin') {
        if (!authClient) {
          throw new Error('ยังไม่ได้ตั้งค่า Supabase Auth');
        }

        window.sessionStorage.setItem(
          postAuthRedirectStorageKey,
          redirectPath.startsWith('/') && !redirectPath.startsWith('//')
            ? redirectPath
            : '/admin',
        );

        const { error } = await authClient.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: new URL('/', window.location.origin).href },
        });
        if (error) {
          throw error;
        }
      },
      async signOut() {
        if (!authClient) {
          return;
        }

        const { error } = await authClient.auth.signOut();
        if (error) {
          throw error;
        }
      },
    }),
    [profile, status, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
