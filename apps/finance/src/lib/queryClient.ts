import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      retry: 1,
      refetchOnWindowFocus: false
    }
  }
})

// Data other people change: refresh sooner and when the tab regains focus.
for (const root of ['requests', 'settlements', 'dashboard', 'budget']) {
  queryClient.setQueryDefaults([root], { staleTime: 30_000, refetchOnWindowFocus: true })
}
