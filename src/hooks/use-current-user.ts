import { useQuery } from '@tanstack/react-query'
import { getMe } from '#/features/users'
import type { CurrentUserOut } from '#/lib/types'

export function useCurrentUser() {
  return useQuery<CurrentUserOut | null>({
    queryKey: ['me'],
    queryFn: () => getMe(),
    staleTime: 60_000,
    retry: false,
  })
}

export function useIsAdminRole(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'MODERATOR'
}
