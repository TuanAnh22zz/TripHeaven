import { matchPath } from 'react-router-dom'
import {
  cilSpeedometer, cilAirplaneMode, cilLocationPin, cilTags, cilCalendar, cilChartLine,
  cilCreditCard, cilPeople, cilNotes, cilFolder, cilLibrary, cilClock,
} from '@coreui/icons'

const navigation = [
  {
    label: 'Tổng quan',
    accent: 'green',
    items: [
      { label: 'Tổng quan', path: '/dashboard', icon: cilSpeedometer },
      { label: 'Đặt tour', path: '/manage-bookings', icon: cilCalendar },
      { label: 'Báo giá tour AI', path: '/manage-ai-quotes', icon: cilCalendar },
      { label: 'Khách hàng', path: '/manage-users', icon: cilPeople },
      { label: 'Phân tích', path: '/analytics', icon: cilChartLine },
    ],
  },
  {
    label: 'Vận hành du lịch',
    accent: 'amber',
    items: [
      { label: 'Tour', path: '/manage-tours', section: '/tours', icon: cilAirplaneMode },
      { label: 'Điểm đến', path: '/manage-destinations', section: '/destinations', icon: cilLocationPin },
      { label: 'Loại tour', path: '/manage-tour-types', section: '/tour-types', icon: cilTags },
      { label: 'Lịch khởi hành', path: '/departures', icon: cilClock },
      { label: 'Thanh toán PayOS', path: '/manage-payments', icon: cilCreditCard },
    ],
  },
  {
    label: 'Nội dung',
    accent: 'blue',
    items: [
      { label: 'Bài viết', path: '/manage-blogs', section: '/blogs', icon: cilNotes },
      { label: 'Danh mục và thẻ', path: '/manage-blog-taxonomy', icon: cilFolder },
      { label: 'Dữ liệu tri thức', path: '/manage-knowledge', icon: cilLibrary },
    ],
  },
]

export function findAdminNavigation(pathname) {
  for (const group of navigation) {
    const item = group.items.find(({ path, section }) =>
      [path, section].some((prefix) => prefix && matchPath({ path: `/admin${prefix}`, end: false }, pathname)),
    )
    if (item) return { group, item }
  }
  return undefined
}

export default navigation
