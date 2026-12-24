'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { api, ApiError } from './api';

export interface Me {
  id: string;
  email: string;
  name: string;
  role: 'TRAVELER' | 'ADMIN';
  /** Sent by GET /users/me only; null when no number is saved. */
  phone?: string | null;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

const ME = ['me'];

const never = () => () => {};

/** Who is signed in: the account, null when nobody is, undefined while it is being asked. */
export function useMe(): Me | null | undefined {
  const query = useQuery({
    queryKey: ME,
    // Anything but an answer (401, an outage) is treated as signed out.
    queryFn: () => api<Me>('/users/me').catch(() => null),
    staleTime: 60_000,
    retry: false,
  });
  // The header may have the answer before the rest of the page wakes up; until then, every part
  // shows what the server sent.
  const awake = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return awake ? query.data : undefined;
}

export function useSignIn() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api<Me>('/users/sign-in', { method: 'POST', body: input }),
    onSuccess: (me) => client.setQueryData(ME, me),
  });
}

/** Registers, then signs in with the same credentials: the API keeps the two apart. */
export function useRegister() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: RegisterInput) => {
      await api('/users/register', { method: 'POST', body: input });
      const { email, password } = input;
      return api<Me>('/users/sign-in', { method: 'POST', body: { email, password } });
    },
    onSuccess: (me) => client.setQueryData(ME, me),
  });
}

export function useSignOut() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api('/users/sign-out', { method: 'POST' }),
    // Everything cached belonged to the account that just left.
    onSuccess: () => {
      client.clear();
      client.setQueryData(ME, null);
    },
  });
}

/** Asks for an email with a link. The answer never says whether the address has an account. */
export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (email: string) =>
      api<null>('/users/password-reset', { method: 'POST', body: { email } }),
  });
}

/** Sets a new password with the secret from the emailed link. */
export function useResetPassword() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { token: string; password: string }) =>
      api<null>('/users/password-reset/confirm', { method: 'POST', body: input }),
    // Every device of the account is signed out, so ask again who is signed in on this one.
    onSuccess: () => void client.resetQueries(),
  });
}

export const isUnauthenticated = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

/** Sends the traveler to sign in, and back to this page after, when a call answered 401. */
export function useSignInRedirect(error: unknown): boolean {
  const router = useRouter();
  const pathname = usePathname();
  const signedOut = isUnauthenticated(error);
  useEffect(() => {
    if (signedOut) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [signedOut, pathname, router]);
  return signedOut;
}
