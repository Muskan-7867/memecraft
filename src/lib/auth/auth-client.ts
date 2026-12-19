import { createAuthClient } from 'better-auth/react'

/** Browser-side Better Auth client. */
export const authClient = createAuthClient({
  baseURL: (import.meta.env?.VITE_APP_URL as string | undefined) || undefined,
  fetchOptions: {
    credentials: 'include',
  },
})

export const { signIn, signUp, signOut, useSession, requestPasswordReset } = authClient
