import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { Notice } from '@/components/ui/primitives'
import type { RouterContext } from '@/lib/auth/guards'

export const Route = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: () => (
    <div className="grid min-h-60 place-items-center text-center">
      <div>
        <h1 className="text-lg font-semibold">Sayfa bulunamadı</h1>
        <Link to="/" className="text-primary underline">Panele dön</Link>
      </div>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="p-6"><Notice tone="danger">Beklenmeyen bir hata oluştu: {(error as Error).message}</Notice></div>
  ),
})
