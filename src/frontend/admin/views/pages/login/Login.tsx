import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import CIcon from '@coreui/icons-react';
import { cilCompass } from '@coreui/icons';
import { useAdminAuth } from '../../../../hook/useAdminAuth';
import { Notice } from '../../../components/AdminUI';
import '../../../../admin_panel.scss';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const { loginAdmin, isLoading, error } = useAdminAuth();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isLoading) void loginAdmin({ username: username.trim(), password }).catch(() => undefined);
  }

  return <main className="admin-login">
    <div className="admin-panel admin-login-box">
      <Link to="/" className="admin-brand"><span className="admin-brand-mark"><CIcon icon={cilCompass} /></span>Trip Heaven</Link>
      <h1>Đăng nhập quản trị</h1>
      {error && <Notice error>{error}</Notice>}
      <form onSubmit={submit}>
        <label>Tên đăng nhập hoặc email<input className="admin-field" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
        <label>Mật khẩu<input className="admin-field" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>
        <label className="admin-login-password"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} /> Hiện mật khẩu</label>
        <button className="admin-button admin-button-primary" type="submit" disabled={isLoading}>{isLoading ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
      </form>
    </div>
  </main>;
}
