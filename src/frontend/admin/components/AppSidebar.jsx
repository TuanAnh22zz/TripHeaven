import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import CIcon from '@coreui/icons-react'
import { cilX } from '@coreui/icons'
import logo from '../../assets/images/1-e1709277145445.png'
import navigation, { findAdminNavigation } from '../_nav'
import AdminAccountMenu from './AdminAccountMenu'

export default function AppSidebar({ open, onClose, sidebarRef, username, onLogout }) {
  const { pathname } = useLocation()
  const currentItem = findAdminNavigation(pathname)?.item

  return (
    <aside id="admin-sidebar" ref={sidebarRef} className={`admin-sidebar ${open ? 'is-open' : ''}`}>
      <div className="admin-brand-row">
        <Link to="/admin/dashboard" className="admin-brand" title="Trip Heaven" aria-label="Trip Heaven · Tổng quan" onClick={onClose}>
          <span className="admin-brand-mark"><img src={logo} alt="" /></span>
          <span className="admin-brand-text">Trip Heaven<small>Quản trị website</small></span>
        </Link>
        <button type="button" className="admin-icon-button admin-mobile-close" aria-label="Đóng menu" onClick={onClose}>
          <CIcon icon={cilX} />
        </button>
      </div>
      <nav className="admin-navigation" aria-label="Điều hướng quản trị">
        {navigation.map(({ label, accent, items }) => (
          <div className="admin-nav-group" data-admin-accent={accent} key={label}>
            <p className="admin-nav-label">{label}</p>
            {items.map((item) => {
              const { label, path, icon } = item
              const active = item === currentItem
              return <Link key={path} to={`/admin${path}`} className={`admin-nav-link ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined} aria-label={label} title={label} onClick={onClose}>
                <CIcon icon={icon} /><span>{label}</span>
              </Link>
            })}
          </div>
        ))}
      </nav>
      <div className="admin-sidebar-footer">
        <AdminAccountMenu username={username} onLogout={onLogout} placement="sidebar" />
      </div>
    </aside>
  )
}
