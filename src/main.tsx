import '@fontsource-variable/figtree'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { toast, Toaster } from 'sonner'
import { routeTree } from './routeTree.gen'
import { startServer } from './server'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 5_000 } },
  mutationCache: new MutationCache({
    // Puantaj, izin, maaş ve ödeme birbirine bağlı: her değişiklikten sonra açık sorgular tazelenir
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => toast.error(e.message),
  }),
})
const router = createRouter({ routeTree, context: { queryClient }, defaultPreload: 'intent', scrollRestoration: true })
declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}

const root = createRoot(document.getElementById('root')!)
startServer()
  .then(() =>
    root.render(
      <StrictMode>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
          <Toaster richColors position="bottom-right" closeButton />
        </QueryClientProvider>
      </StrictMode>,
    ),
  )
  .catch((e: Error) => root.render(<p style={{ padding: 24 }}>Uygulama başlatılamadı: {e.message}</p>))
