import React, { Suspense } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import routes from '../routes'
import { findAdminNavigation } from '../_nav'

export default function AppContent() {
  const { pathname } = useLocation()
  const accent = findAdminNavigation(pathname)?.group.accent

  return (
    <main className="admin-main" id="admin-main" data-admin-accent={accent}>
      <Suspense fallback={<div className="admin-state" role="status">Đang tải trang…</div>}>
        <Routes>
          {routes.map(({ path, element: Component }) => <Route key={path} path={path} element={<Component />} />)}
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="*" element={<div className="admin-state"><h1>Không tìm thấy trang</h1><Link to="/admin/dashboard">Về tổng quan</Link></div>} />
        </Routes>
      </Suspense>
    </main>
  )
}
