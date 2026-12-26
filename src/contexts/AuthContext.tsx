'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clientAuthApi,
  clientInMemoryAuth,
  clientPortalApi,
  type ClientAuthLoginResult,
  type ClientTwoFactorChallenge,
} from '@/lib/api/client-api';
import {
  clientSessionStore,
  type ClientBusinessOption,
  type ClientProfile,
} from '@/lib/api/client-session';
import { disconnectClientMessagesSocket } from '@/lib/realtime/client-messages-socket';
import { queryKeys } from '@/lib/server-state/query-keys';

interface AuthState {
  isLoggedIn: boolean;
  userEmail: string;
  userName: string;
  businessId: string;
  clientId: string;
  mustChangePassword: boolean;
  /** Every business this login is a client of; more than one shows the switcher. */
  businesses: ClientBusinessOption[];
}

export type LoginResult =
  | { status: 'authenticated'; mustChangePassword: boolean }
  | ({ status: 'two_factor_required' } & ClientTwoFactorChallenge);

interface AuthContextType {
  auth: AuthState;
  isHydrated: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  /** Completes a 2FA sign-in with an app code or recovery code. */
  verifyTwoFactor: (challengeToken: string, code: string) => Promise<{ mustChangePassword: boolean }>;
  logout: () => Promise<void>;
  /** Signs the session in to another of the client's businesses, then reloads the portal. */
  /** Reloads into the other business at `redirectTo` (default the dashboard). */
  switchBusiness: (businessId: string, redirectTo?: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Mirrors a profile edit into the session without another round trip. */
  applyProfileUpdate: (update: { name: string; phone: string | null }) => void;
  changePassword: (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => Promise<void>;
}

const EMPTY_AUTH: AuthState = {
  isLoggedIn: false,
  userEmail: '',
  userName: '',
  businessId: '',
  clientId: '',
  mustChangePassword: false,
  businesses: [],
};

const AuthContext = createContext<AuthContextType | null>(null);

const toAuthState = (client: ClientProfile): AuthState => ({
  isLoggedIn: true,
  userEmail: client.email,
  userName: client.name,
  businessId: client.businessId,
  clientId: client._id,
  mustChangePassword: Boolean(client.mustChangePassword),
  businesses: client.businesses ?? [],
});

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [auth, setAuth] = useState<AuthState>(EMPTY_AUTH);
  const [isHydrated, setIsHydrated] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    let isMounted = true;

    const hydrate = async () => {
      // Optimistically show stored profile while the server verifies the cookie.
      const stored = clientSessionStore.get();
      if (stored && isMounted) setAuth(toAuthState(stored.client));

      try {
        const profile = await clientAuthApi.me();
        if (!isMounted) return;

        clientSessionStore.set({ client: profile });
        setAuth(toAuthState(profile));
      } catch {
        if (!isMounted) return;

        clientSessionStore.clear();
        clientInMemoryAuth.clear();
        disconnectClientMessagesSocket();
        setAuth(EMPTY_AUTH);
      } finally {
        if (isMounted) setIsHydrated(true);
      }
    };

    void hydrate();

    return () => {
      isMounted = false;
    };
  }, []);

  const startSession = (data: ClientAuthLoginResult) => {
    clientSessionStore.set({ client: data.client });
    clientInMemoryAuth.set(data.accessToken);
    setAuth(toAuthState(data.client));
    return { mustChangePassword: Boolean(data.client.mustChangePassword) };
  };

  const login = async (email: string, password: string): Promise<LoginResult> => {
    const outcome = await clientAuthApi.login({ email, password });

    if (outcome.type === 'two_factor_required') {
      return {
        status: 'two_factor_required',
        challengeToken: outcome.challengeToken,
        expiresIn: outcome.expiresIn,
        methods: outcome.methods,
      };
    }

    return { status: 'authenticated', ...startSession(outcome) };
  };

  const verifyTwoFactor = async (challengeToken: string, code: string) => {
    const data = await clientAuthApi.verifyTwoFactor({ challengeToken, code });
    return startSession(data);
  };

  const logout = async () => {
    try {
      await clientAuthApi.logout();
    } catch {
      // Best effort logout — local state is cleared regardless.
    } finally {
      clientSessionStore.clear();
      clientInMemoryAuth.clear();
      disconnectClientMessagesSocket();
      // Per-account status drives the 2FA reminder; never let it carry over to the next sign-in.
      queryClient.removeQueries({ queryKey: queryKeys.twoFactor });
      queryClient.removeQueries({ queryKey: queryKeys.profile });
      setAuth(EMPTY_AUTH);
    }
  };

  const switchBusiness = async (businessId: string, redirectTo = '/dashboard') => {
    if (businessId === auth.businessId) return;
    const data = await clientAuthApi.switchBusiness(businessId);
    clientSessionStore.set({ client: data.client });
    // Every cached page, prefetch and the messages socket belong to the old business: a fresh
    // load of the dashboard resets them all at once.
    window.location.assign(redirectTo);
  };

  const refreshProfile = async () => {
    const profile = await clientAuthApi.me();
    clientSessionStore.set({ client: profile });
    setAuth(toAuthState(profile));
  };

  const applyProfileUpdate = ({ name, phone }: { name: string; phone: string | null }) => {
    const existingSession = clientSessionStore.get();
    if (existingSession) {
      clientSessionStore.set({
        client: { ...existingSession.client, name, phone: phone ?? undefined },
      });
    }
    setAuth((previous) => ({ ...previous, userName: name }));
  };

  const changePassword = async (input: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) => {
    await clientPortalApi.changePassword(input);

    const existingSession = clientSessionStore.get();
    if (existingSession) {
      clientSessionStore.set({
        client: {
          ...existingSession.client,
          mustChangePassword: false,
        },
      });
    }

    // Re-login with the new password to rotate cookies while keeping the session alive.
    // With 2FA on, login only returns a challenge, so the existing cookies are kept instead.
    if (auth.userEmail) {
      try {
        const relogin = await clientAuthApi.login({
          email: auth.userEmail,
          password: input.newPassword,
        });

        if (relogin.type === 'session') {
          clientSessionStore.set({
            client: {
              ...relogin.client,
              mustChangePassword: false,
            },
          });
          clientInMemoryAuth.set(relogin.accessToken);
        }
      } catch {
        // If re-login fails, cookies from the change-password call remain valid.
      }
    }

    setAuth((previous) => ({
      ...previous,
      mustChangePassword: false,
    }));
  };

  const value = {
    auth,
    isHydrated,
    login,
    verifyTwoFactor,
    logout,
    switchBusiness,
    refreshProfile,
    applyProfileUpdate,
    changePassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
