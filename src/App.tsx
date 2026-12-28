import { QueryClientProvider } from '@tanstack/react-query'
import { Component, lazy, Suspense, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AppServices } from './components/AppServices'
import { Layout } from './components/Layout'
import { Button, Empty, LinkButton } from './components/ui'
import { queryClient } from './lib/queries'
import type { Role } from './lib/types'
import { NewPassword } from './pages/Auth'
import { Landing } from './pages/Landing'
import { useIsManager, useSession } from './stores/session'

const Dashboard = lazy(() => import('./pages/Dashboard')); const Products = lazy(() => import('./pages/Products')); const ProductDetail = lazy(() => import('./pages/ProductDetail')); const ProductForm = lazy(() => import('./pages/ProductForm')); const ImportProducts = lazy(() => import('./pages/ImportProducts'))
const BulkOperation = lazy(() => import('./pages/BulkOperation')); const Movements = lazy(() => import('./pages/Movements')); const Corrections = lazy(() => import('./pages/Corrections')); const StocktakingList = lazy(() => import('./pages/StocktakingList')); const StocktakingDetail = lazy(() => import('./pages/StocktakingDetail'))
const Reports = lazy(() => import('./pages/Reports')); const Catalog = lazy(() => import('./pages/Catalog')); const Users = lazy(() => import('./pages/Users')); const Audit = lazy(() => import('./pages/Audit')); const Integrity = lazy(() => import('./pages/Integrity')); const SettingsPage = lazy(() => import('./pages/Settings')); const Submissions = lazy(() => import('./pages/Submissions')); const Notifications = lazy(() => import('./pages/Notifications')); const SyncCenter = lazy(() => import('./pages/SyncCenter'))

class Boundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> { override state = { failed: false }; static getDerivedStateFromError() { return { failed: true } } override render() { return this.state.failed ? this.props.fallback : this.props.children } }
function Crash() { const { t } = useTranslation(); return <div className="mx-auto max-w-lg p-6 pt-20"><Empty title={t('errors.crash')}><Button onClick={() => location.reload()}>{t('pwa.reload')}</Button></Empty></div> }
function NotFound() { const { t } = useTranslation(); const manager = useIsManager(); return <Empty title={t('errors.page')}><LinkButton to="/">{t(manager ? 'nav.myOperations' : 'nav.dashboard')}</LinkButton></Empty> }
/** Convenience only: the API enforces the same roles on every request. */
function Only({ roles }: { roles: Role[] }) { const role = useSession((s) => s.user?.role); return role && roles.includes(role) ? <Outlet /> : <NotFound /> }

function Home() { return useIsManager() ? <Submissions /> : <Dashboard /> }

function Pages() {
  const { t } = useTranslation(); const status = useSession((s) => s.status); const user = useSession((s) => s.user)
  if (status === 'loading') return <div role="status" aria-label={t('common.loading')} className="flex min-h-dvh items-center justify-center bg-brand"><img src="/logo.svg" alt="" className="size-20 animate-pulse" /></div>
  if (!user) return <Routes><Route path="/" element={<Landing />} /><Route path="/login" element={<Landing />} /><Route path="/signup" element={<Landing />} /><Route path="*" element={<Navigate to="/login" replace />} /></Routes>
  if (user.mustChangePassword) return <NewPassword />
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} /><Route path="/signup" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} /><Route path="settings" element={<SettingsPage />} />
        <Route element={<Only roles={['SUPERADMIN', 'STOCK_MANAGER']} />}><Route path="operations/new" element={<BulkOperation />} /><Route path="sync" element={<SyncCenter />} /></Route>
        <Route element={<Only roles={['SUPERADMIN', 'VIEWER']} />}><Route path="products" element={<Products />} /><Route path="products/:id" element={<ProductDetail />} /><Route path="movements" element={<Movements />} /><Route path="stocktaking" element={<StocktakingList />} /><Route path="stocktaking/:id" element={<StocktakingDetail />} /><Route path="reports" element={<Reports />} /><Route path="reports/:id" element={<Reports />} /><Route path="notifications" element={<Notifications />} /></Route>
        <Route element={<Only roles={['SUPERADMIN']} />}><Route path="submissions" element={<Submissions />} /><Route path="products/new" element={<ProductForm />} /><Route path="products/import" element={<ImportProducts />} /><Route path="products/:id/edit" element={<ProductForm />} /><Route path="corrections" element={<Corrections />} /><Route path="catalog" element={<Catalog />} /><Route path="users" element={<Users />} /><Route path="audit" element={<Audit />} /><Route path="integrity" element={<Integrity />} /></Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
export default function App() { return <Boundary fallback={<Crash />}><QueryClientProvider client={queryClient}><BrowserRouter><Suspense><Pages /></Suspense><AppServices /></BrowserRouter></QueryClientProvider></Boundary> }
