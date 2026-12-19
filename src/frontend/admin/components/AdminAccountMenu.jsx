import React from 'react'
import { Link } from 'react-router-dom'
import { CDropdown, CDropdownItem, CDropdownMenu, CDropdownToggle } from '@coreui/react'
import CIcon from '@coreui/icons-react'
import { cilAccountLogout, cilExternalLink } from '@coreui/icons'

export default function AdminAccountMenu({ username, onLogout, placement = 'header' }) {
  const name = username || 'Quản trị viên'
  return (
    <CDropdown alignment={placement === 'sidebar' ? 'start' : 'end'} direction={placement === 'sidebar' ? 'dropup' : 'dropdown'} className={`admin-account-menu admin-account-${placement}`}>
      <CDropdownToggle className="admin-account" color="light" aria-label={`Tài khoản quản trị · ${name}`}>
        <span className="admin-account-avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
        {placement === 'sidebar' && <span className="admin-account-name"><strong>{name}</strong><small>Quản trị viên</small></span>}
      </CDropdownToggle>
      <CDropdownMenu>
        <div className="admin-account-menu-label"><strong>{name}</strong><small>Quản trị viên</small></div>
        <CDropdownItem as={Link} to="/"><CIcon icon={cilExternalLink} className="me-2" />Xem website</CDropdownItem>
        <CDropdownItem as="button" onClick={onLogout}><CIcon icon={cilAccountLogout} className="me-2" />Đăng xuất</CDropdownItem>
      </CDropdownMenu>
    </CDropdown>
  )
}
