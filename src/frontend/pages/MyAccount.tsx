import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRightFromBracket, faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons';
import Banner from '../Components/All/Banner';
import { useAuth } from '../context/AuthContext';
import userService from '../services/user.service';

type ProfileForm = { first_name: string; last_name: string; phone: string; address: string };
type PasswordForm = { currentPassword: string; newPassword: string; confirmPassword: string };
const inputClass = 'min-h-12 w-full rounded-xl border border-[#d8dfd8] bg-white px-3.5 text-sm text-[#29382e] outline-none transition placeholder:text-[#a0aaa1] hover:border-[#aebcaf] focus:border-main focus:ring-2 focus:ring-main/20 disabled:bg-[#f4f6f3] disabled:text-[#79837b]';

function ProfileField({ label, value, editing, onChange, type = 'text', readOnly = false }: {
  label: string; value: string; editing?: boolean; onChange?: (value: string) => void; type?: string; readOnly?: boolean;
}) {
  return <label className="block"><span className="mb-2 block text-[13px] font-medium text-[#5f6d62]">{label}</span>{editing && !readOnly
    ? <input type={type} value={value} onChange={(event) => onChange?.(event.target.value)} className={inputClass} />
    : <div className={`flex min-h-12 items-center border-b border-[#e6ebe5] text-sm ${value ? 'text-[#2c3a30]' : 'text-[#9aa39b]'}`}>{value || 'Chưa cập nhật'}</div>}</label>;
}

export default function MyAccount() {
  const { user, logout, setUser } = useAuth();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [profile, setProfile] = useState<ProfileForm>({ first_name: '', last_name: '', phone: '', address: '' });
  const [password, setPassword] = useState<PasswordForm>({ currentPassword: '', newPassword: '', confirmPassword: '' });

  useEffect(() => {
    if (!user) { navigate('/login', { replace: true }); return; }
    setProfile({ first_name: user.first_name || '', last_name: user.last_name || '', phone: user.phone || '', address: user.address || '' });
  }, [user, navigate]);
  if (!user) return null;

  const memberName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || 'Thành viên Trip Heaven';
  const initials = memberName.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join('').toLocaleUpperCase();
  const updateProfileField = (field: keyof ProfileForm, value: string) => setProfile((current) => ({ ...current, [field]: value }));
  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!profile.first_name.trim() || !profile.last_name.trim()) { setNotice({ type: 'error', text: 'Vui lòng nhập đầy đủ họ và tên.' }); return; }
    setSavingProfile(true); setNotice(null);
    try {
      const response = await userService.update(user.user_id, { first_name: profile.first_name.trim(), last_name: profile.last_name.trim(), phone: profile.phone.trim(), address: profile.address.trim() });
      const updatedUser = response?.data;
      if (!updatedUser || typeof updatedUser !== 'object' || !('user_id' in updatedUser)) throw new Error('API hiện chưa hỗ trợ cập nhật hồ sơ người dùng.');
      setUser(updatedUser);
      const storage = localStorage.getItem('token') ? localStorage : sessionStorage;
      storage.setItem('user', JSON.stringify(updatedUser));
      setEditing(false); setNotice({ type: 'success', text: 'Thông tin cá nhân đã được cập nhật.' });
    } catch (error: any) { setNotice({ type: 'error', text: error?.response?.data?.message || error?.message || 'Không thể cập nhật thông tin. Vui lòng thử lại.' }); }
    finally { setSavingProfile(false); }
  };
  const savePassword = async (event: FormEvent) => {
    event.preventDefault(); setNotice(null);
    if (!password.currentPassword || !password.newPassword || !password.confirmPassword) { setNotice({ type: 'error', text: 'Vui lòng điền đầy đủ các trường mật khẩu.' }); return; }
    if (password.newPassword.length < 8) { setNotice({ type: 'error', text: 'Mật khẩu mới cần có ít nhất 8 ký tự.' }); return; }
    if (password.newPassword !== password.confirmPassword) { setNotice({ type: 'error', text: 'Mật khẩu xác nhận chưa khớp.' }); return; }
    setSavingPassword(true);
    try { await userService.changePassword(user.user_id, { currentPassword: password.currentPassword, newPassword: password.newPassword }); setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' }); setNotice({ type: 'success', text: 'Mật khẩu đã được thay đổi.' }); }
    catch (error: any) { setNotice({ type: 'error', text: error?.response?.data?.message || error?.message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu hiện tại.' }); }
    finally { setSavingPassword(false); }
  };
  const cancelEditing = () => { setProfile({ first_name: user.first_name || '', last_name: user.last_name || '', phone: user.phone || '', address: user.address || '' }); setEditing(false); setNotice(null); };
  const handleLogout = () => { logout(); navigate('/login', { replace: true }); };

  return <main className="min-h-[60vh] bg-[#f7faf6] pb-16 text-[#26352b]">
    <Banner text1="Tài khoản cá nhân" text2="Trang chủ" link2="/" />
    <div className="mx-auto max-w-6xl px-5 pt-7 sm:px-8 sm:pt-9">
      <nav className="mb-8 flex gap-6 overflow-x-auto border-b border-[#e4e9e3]" aria-label="Khu vực tài khoản">
        <Link to="/my-bookings" className="shrink-0 border-b-2 border-transparent pb-3 text-sm font-medium text-[#78827a] transition hover:text-[#316b49]">Chuyến đi của tôi</Link>
        <Link to="/my-account" aria-current="page" className="shrink-0 border-b-2 border-main pb-3 text-sm font-semibold text-[#388e3c]">Thông tin cá nhân</Link>
        <Link to="/my-ai-tours" className="shrink-0 border-b-2 border-transparent pb-3 text-sm font-medium text-slate-600 hover:text-main">Tour AI của tôi</Link>
      </nav>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#dcebdc] bg-[#edf7ed] p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-4">
          <div aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-main text-lg font-semibold text-[#173e31] shadow-inner shadow-white/40">{initials}</div>
          <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#388e3c]">Thành viên Trip Heaven</p><p className="mt-1 truncate font-sans text-xl font-medium text-[#263b2b]">{memberName}</p><p className="mt-0.5 truncate text-sm text-[#657568]">{user.email}</p></div>
        </div>
        <button type="button" onClick={handleLogout} className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-[#657568] transition hover:bg-white/70 hover:text-[#a34c42]"><FontAwesomeIcon icon={faArrowRightFromBracket} /> Đăng xuất</button>
      </div>
      {notice && <div role="status" className={`mb-6 rounded-xl border-l-2 px-4 py-3 text-sm ${notice.type === 'success' ? 'border-main bg-[#eaf6eb] text-[#2d6544]' : 'border-[#b3574e] bg-[#fbf2ef] text-[#8f4139]'}`}>{notice.text}</div>}

      <section aria-labelledby="profile-heading" className="grid gap-7 rounded-3xl border border-[#e3ece2] bg-white p-5 shadow-[0_8px_30px_rgba(45,95,55,.045)] sm:p-7 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
        <div><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#388e3c]">Hồ sơ</p><h2 id="profile-heading" className="mt-2 font-sans text-2xl font-medium tracking-[-.02em] text-[#28392e]">Thông tin cá nhân</h2><p className="mt-2 max-w-[220px] text-sm leading-6 text-[#7a857c]">Thông tin liên hệ giúp chúng tôi phục vụ chuyến đi của bạn chu đáo hơn.</p></div>
        <form onSubmit={saveProfile}>
          <div className="mb-6 flex items-center justify-between border-b border-[#e4e9e3] pb-4"><p className="text-sm text-[#78827a]">Hồ sơ thành viên</p>{!editing && <button type="button" onClick={() => { setNotice(null); setEditing(true); }} className="min-h-9 rounded-lg px-3 text-sm font-semibold text-[#388e3c] transition hover:bg-[#edf7ed]">Chỉnh sửa</button>}</div>
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            <ProfileField label="Họ" value={profile.first_name} editing={editing} onChange={(value) => updateProfileField('first_name', value)} />
            <ProfileField label="Tên" value={profile.last_name} editing={editing} onChange={(value) => updateProfileField('last_name', value)} />
            <ProfileField label="Email" value={user.email} readOnly />
            <ProfileField label="Số điện thoại" value={profile.phone} editing={editing} onChange={(value) => updateProfileField('phone', value)} type="tel" />
            <div className="sm:col-span-2"><ProfileField label="Địa chỉ" value={profile.address} editing={editing} onChange={(value) => updateProfileField('address', value)} /></div>
          </div>
          {user.date_of_birth && <div className="mt-5 max-w-none sm:max-w-[calc(50%-1rem)]"><ProfileField label="Ngày sinh" value={new Date(user.date_of_birth).toLocaleDateString('vi-VN')} /></div>}
          {editing && <div className="mt-7 flex flex-col-reverse gap-3 border-t border-[#e4e9e3] pt-5 sm:flex-row sm:justify-end"><button type="button" onClick={cancelEditing} className="min-h-11 rounded-xl px-5 text-sm font-semibold text-[#657168] transition hover:bg-[#f4f7f3] hover:text-[#26352b]">Hủy</button><button type="submit" disabled={savingProfile} className="min-h-11 rounded-xl bg-main px-5 text-sm font-semibold text-[#173e31] transition hover:bg-[#43a047] active:bg-[#388e3c] disabled:cursor-not-allowed disabled:opacity-55">{savingProfile ? 'Đang lưu…' : 'Lưu thay đổi'}</button></div>}
        </form>
      </section>

      <section id="change-password" aria-labelledby="password-heading" className="mt-5 grid gap-7 rounded-3xl border border-[#e3ece2] bg-white p-5 shadow-[0_8px_30px_rgba(45,95,55,.045)] sm:p-7 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-12">
        <div><p className="text-[11px] font-semibold uppercase tracking-[.18em] text-[#388e3c]">Bảo mật</p><h2 id="password-heading" className="mt-2 font-sans text-2xl font-medium tracking-[-.02em] text-[#28392e]">Đổi mật khẩu</h2><p className="mt-2 max-w-[220px] text-sm leading-6 text-[#7a857c]">Mật khẩu mới cần có ít nhất 8 ký tự.</p></div>
        <form onSubmit={savePassword} className="max-w-2xl">
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {([['currentPassword', 'Mật khẩu hiện tại'], ['newPassword', 'Mật khẩu mới'], ['confirmPassword', 'Xác nhận mật khẩu mới']] as const).map(([field, label]) => <label key={field} className={`block ${field === 'currentPassword' ? 'sm:col-span-2 sm:max-w-[calc(50%-1rem)]' : ''}`}><span className="mb-2 block text-[13px] font-medium text-[#5f6d62]">{label}</span><span className="relative block"><input type={showPasswords ? 'text' : 'password'} autoComplete={field === 'currentPassword' ? 'current-password' : 'new-password'} value={password[field]} onChange={(event) => setPassword((current) => ({ ...current, [field]: event.target.value }))} className={`${inputClass} pr-12`} /><button type="button" aria-label={showPasswords ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPasswords((visible) => !visible)} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#89958b] transition hover:text-[#316b49]"><FontAwesomeIcon icon={showPasswords ? faEyeSlash : faEye} /></button></span></label>)}
          </div>
          <div className="mt-6 flex justify-end border-t border-[#e4e9e3] pt-5"><button type="submit" disabled={savingPassword} className="min-h-11 w-full rounded-xl bg-main px-5 text-sm font-semibold text-[#173e31] transition hover:bg-[#43a047] active:bg-[#388e3c] disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto">{savingPassword ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}</button></div>
        </form>
      </section>
      <p className="mt-10 border-t border-[#e4e9e3] pt-5 text-xs leading-5 text-[#8a948b]">Địa chỉ email hiện được liên kết với tài khoản và chưa thể thay đổi tại đây.</p>
    </div>
  </main>;
}
