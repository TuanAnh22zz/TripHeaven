import React, { useEffect, useState } from 'react'
import { Link, matchPath, useLocation } from 'react-router-dom'
import CIcon from '@coreui/icons-react'
import { cilChevronRight, cilMenu, cilSearch } from '@coreui/icons'
import navigation, { findAdminNavigation } from '../_nav'
import routes from '../routes'
import AdminAccountMenu from './AdminAccountMenu'
import { Dialog, ListState, matches, SearchField } from './AdminUI'

const items = navigation.flatMap((group) => group.items)

export default function AppHeader({ expanded, onToggle, onLogout, toggleRef, username }) {
  const { pathname } = useLocation()
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const current = findAdminNavigation(pathname)
  const currentItem = current?.item
  const currentRoute = routes.find((route) => matchPath(`/admin${route.path}`, pathname))
  const detailLabels = {
    '/manage-bookings': 'Chi tiết đặt tour',
    '/manage-payments': 'Chi tiết giao dịch',
    '/manage-users': 'Thông tin tài khoản',
  }
  const routeName = currentRoute?.path.endsWith('/*') && pathname.replace(/\/$/, '') !== `/admin${currentItem?.path}`
    ? detailLabels[currentItem?.path] || currentRoute.name
    : currentRoute?.name
  const nestedPage = currentItem && routeName && currentItem.label !== routeName
  const results = items.filter((item) => matches(search, item.label))

  useEffect(() => {
    function shortcut(event) {
      if (!event.ctrlKey && !event.metaKey) return
      if (event.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]') || document.querySelector('.admin-sidebar.is-open')) return
      event.preventDefault()
      setSearch('')
      setSearchOpen(true)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  return (
    <header className="admin-topbar" data-admin-accent={current?.group.accent}>
      <div className="admin-topbar-start">
        <button ref={toggleRef} type="button" className="admin-icon-button admin-sidebar-trigger" onClick={onToggle} aria-label="Bật hoặc tắt menu" aria-controls="admin-sidebar" aria-expanded={expanded}>
          <CIcon icon={cilMenu} />
        </button>
        <span className="admin-topbar-divider" aria-hidden="true" />
        <nav className="admin-breadcrumbs" aria-label="Vị trí hiện tại">
          <Link className="admin-root-crumb" to="/admin/dashboard">Quản trị</Link>
          <CIcon className="admin-root-crumb" icon={cilChevronRight} aria-hidden="true" />
          {nestedPage && <><Link to={`/admin${currentItem.path}`}>{currentItem.label}</Link><CIcon icon={cilChevronRight} aria-hidden="true" /></>}
          <span aria-current="page">{routeName || currentItem?.label || 'Tổng quan'}</span>
        </nav>
      </div>
      <div className="admin-topbar-end">
        <button className="admin-button admin-command" type="button" onClick={() => { setSearch(''); setSearchOpen(true) }} aria-label="Tìm nhanh trang quản trị">
          <CIcon icon={cilSearch} /><span>Tìm trang…</span><kbd>⌘/Ctrl K</kbd>
        </button>
        <AdminAccountMenu username={username} onLogout={onLogout} />
      </div>
      {searchOpen && <Dialog title="Tìm trang quản trị" onClose={() => setSearchOpen(false)}>
        <div className="admin-command-search"><SearchField value={search} onChange={setSearch} placeholder="Nhập tên trang" autoFocus /></div>
        {results.length ? <nav className="admin-command-results" aria-label="Trang quản trị">
          {results.map(({ label, path, icon }) => <Link className="admin-nav-link" key={path} to={`/admin${path}`} onClick={() => setSearchOpen(false)}>
            <CIcon icon={icon} /><span>{label}</span>
          </Link>)}
        </nav> : <ListState empty="Không tìm thấy trang phù hợp." />}
      </Dialog>}
    </header>
  )
}
