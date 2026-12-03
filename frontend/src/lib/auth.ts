import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { api, ApiError } from './api'

export type Me = { id: string; email: string; timezone: string }

export const meKey = ['me'] as const

/** The signed-in user, or null when not signed in. */
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async (): Promise<Me | null> => {
      try {
        return await api<Me>('/me')
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null
        throw e
      }
    },
    staleTime: 5 * 60_000,
  })
}

export function useRequestLink() {
  return useMutation({
    mutationFn: (email: string) => api('/auth/login', { method: 'POST', body: { email } }),
  })
}

/** Signs out and goes to the sign-in page. Every Sign out button uses this. */
export function useSignOut() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      // Not qc.clear(): that detaches the components already watching "me", so the page
      // would never learn that the user signed out. Set "me" to null instead, and drop
      // everything else that belonged to the user.
      qc.setQueryData(meKey, null)
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== meKey[0] })
      navigate('/login', { replace: true })
    },
  })
}
