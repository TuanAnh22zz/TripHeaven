import type { ReactNode } from 'react';
import CIcon from '@coreui/icons-react';
import { cilArrowBottom, cilArrowTop } from '@coreui/icons';
import { date } from '../../components/AdminUI';

export interface DailyTrend {
  days: { day: string; value: bigint }[];
  format: (value: bigint) => string;
}

const percentage = new Intl.NumberFormat('vi-VN', {
  style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero',
});

function Trend({ days, format }: DailyTrend) {
  const recent = days.slice(-7);
  if (recent.length < 7) return null;

  const previous = days.slice(-14, -7);
  const sum = (points: DailyTrend['days']) => points.reduce((total, { value }) => total + value, 0n);
  const currentTotal = sum(recent);
  const previousTotal = sum(previous);
  const max = recent.reduce((highest, { value }) => value > highest ? value : highest, 0n);
  const change = currentTotal - previousTotal;
  const comparable = previous.length === 7;
  const tone = !comparable || change === 0n ? 'steady' : change > 0n ? 'up' : 'down';
  const baseline = !comparable ? 'Chưa đủ hai kỳ 7 ngày'
    : `7 ngày gần nhất (gồm hôm nay) ${format(currentTotal)} · 7 ngày trước đó ${format(previousTotal)}`;
  let label = '7 ngày gần nhất';
  if (comparable) {
    label = change === 0n ? (currentTotal === 0n ? 'Chưa phát sinh' : 'Đi ngang')
      : previousTotal === 0n ? 'Có phát sinh'
        : percentage.format(Number(change) / Number(previousTotal));
  }

  return <div className="admin-kpi-trend">
    <span className={`admin-kpi-change is-${tone}`} title={baseline} aria-label={`${label}. ${baseline}`}>
      {tone !== 'steady' && <CIcon icon={tone === 'up' ? cilArrowTop : cilArrowBottom} aria-hidden="true" />}
      {label}
    </span>
    <div className="admin-kpi-bars" role="img" aria-label={recent.map(({ day, value }) => `${date(day)} ${format(value)}`).join(' · ')}>
      {recent.map(({ day, value }) => <span key={day} title={`${date(day)} · ${format(value)}`}
        className={value === 0n ? 'is-zero' : undefined}
        style={{ height: value && max ? `${Math.max(10, Number(value * 100n / max))}%` : '2px' }} />)}
    </div>
  </div>;
}

export default function SummaryCards({ items, columns = 4, compact = false }: {
  items: { label: string; value: ReactNode; note?: ReactNode; icon?: string[]; trend?: DailyTrend }[];
  columns?: 3 | 4;
  compact?: boolean;
}) {
  return <div className={`admin-summary-grid ${columns === 3 ? 'admin-three' : ''}`}>
    {items.map(({ label, value, note, icon, trend }) => <article key={label} className={`admin-panel admin-summary-card ${compact ? 'admin-compact-card' : 'admin-overview-card'}`}>
      <div>
        <div className="admin-summary-title">
          <span className="admin-summary-label">{label}</span>
          {icon && <span className="admin-summary-icon"><CIcon icon={icon} aria-hidden="true" /></span>}
        </div>
        <strong className="admin-summary-value">{value}</strong>
        {trend && <Trend {...trend} />}
      </div>
      {note && <div className="admin-summary-note">{note}</div>}
    </article>)}
  </div>;
}
