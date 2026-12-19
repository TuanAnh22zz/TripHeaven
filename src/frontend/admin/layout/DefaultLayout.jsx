import React, { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import '../../admin_panel.scss'
import '../admin-workspace.css'
import AppContent from '../components/AppContent'
import AppHeader from '../components/AppHeader'
import AppSidebar from '../components/AppSidebar'
import { adminGet } from '../services/admin-api'

const mobileViewport = '(max-width: 767px)'

export default function DefaultLayout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('trip-heaven-admin-sidebar') === 'collapsed')
  const [mobile, setMobile] = useState(() => window.matchMedia(mobileViewport).matches)
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState(null)
  const [sessionError, setSessionError] = useState(false)
  const [retry, setRetry] = useState(0)
  const toggleRef = useRef(null)
  const sidebarRef = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()
  const lastLocation = useRef(location)
  useEffect(() => { lastLocation.current = location }, [location])
  const token = localStorage.getItem('admin_token')

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    adminGet('/admin/session', undefined, controller.signal).then(setSession).catch((error) => {
      if (controller.signal.aborted) return
      if ([401, 403].includes(error.response?.status)) {
        localStorage.removeItem('admin_token')
        const { pathname, search } = lastLocation.current
        navigate('/admin_login', { replace: true, state: { from: pathname + search } })
      } else setSessionError(true)
    })
    return () => controller.abort()
  }, [token, retry, navigate, location.pathname])

  useEffect(() => {
    const query = window.matchMedia(mobileViewport)
    const update = (event) => { setMobile(event.matches); setOpen(false) }
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => { setOpen(false) }, [location.pathname])

  useEffect(() => {
    if (!open || !mobile) return
    sidebarRef.current?.querySelector('button')?.focus()
    const onEscape = (event) => {
      if (event.key === 'Escape') { setOpen(false); requestAnimationFrame(() => toggleRef.current?.focus()) }
    }
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [open, mobile])

  function toggleSidebar() {
    if (mobile) { setOpen(!open); return }
    localStorage.setItem('trip-heaven-admin-sidebar', collapsed ? 'expanded' : 'collapsed')
    setCollapsed(!collapsed)
  }

  function closeSidebar() {
    if (!open) return
    setOpen(false)
    requestAnimationFrame(() => toggleRef.current?.focus())
  }

  function logout() {
    localStorage.removeItem('admin_token')
    navigate('/admin_login', { replace: true })
  }

  if (!token) return <Navigate to="/admin_login" replace state={{ from: location.pathname + location.search }} />
  if (!session) return <div className="admin-shell"><main className="admin-state" role={sessionError ? 'alert' : 'status'}>
    {sessionError ? <><p>Không thể xác minh phiên quản trị.</p><button className="admin-button" onClick={() => { setSessionError(false); setRetry(retry + 1) }}>Thử lại</button></> : 'Đang xác minh phiên quản trị…'}
  </main></div>

  return (
    <div className={`admin-shell ${collapsed ? 'is-collapsed' : ''}`} data-coreui-theme="light">
      <AppSidebar open={open} onClose={closeSidebar} sidebarRef={sidebarRef} username={session.username} onLogout={logout} />
      {mobile && open && <button className="admin-scrim" aria-label="Đóng menu" onClick={closeSidebar} tabIndex={-1} />}
      <div className="admin-workspace" ref={(node) => { if (node) node.inert = mobile && open }}>
        <AppHeader expanded={mobile ? open : !collapsed} onToggle={toggleSidebar} onLogout={logout} toggleRef={toggleRef} username={session.username} />
        <AppContent />
      </div>
    </div>
  )
}
