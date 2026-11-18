import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"

type QueryProviderProps = { children: React.ReactNode }

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 min
      gcTime: 10 * 60 * 1000 // 10 min
    },
    mutations: {
      retry: false
    }
  },
});

// DEV only: lets headless fidelity checks seed the cache with the Dataverse seed rows outside the
// Power Apps host (see README, "Fidelity checks"). Never present in the production build.
if (import.meta.env.DEV) (window as unknown as { __vmQueryClient?: QueryClient }).__vmQueryClient = queryClient

export function QueryProvider({ children }: QueryProviderProps) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}