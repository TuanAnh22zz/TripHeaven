// src/Components/All/HeaderTop.tsx

import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEnvelope, faPhone, faCircleUser } from '@fortawesome/free-solid-svg-icons';
import LayoutContainer from '../../Components/All/LayoutContainer';
import { useAuth } from '../../context/AuthContext';

const EmailIcon = <FontAwesomeIcon icon={faEnvelope} className='group-hover:text-white text-[#4CAF50] duration-1000' />;
const PhoneIcon = <FontAwesomeIcon icon={faPhone} className='group-hover:text-white text-[#4CAF50] duration-1000' />;

interface HeaderTopProps {
  type: string;
  icon: React.ReactNode;
  text: string;
  href: string;
}

const contactInfo: HeaderTopProps[] = [
  {
    type: 'email',
    icon: EmailIcon,
    text: 'nguyentuananh22042004@gmail.com',
    href: 'mailto:nguyentuananh22042004@gmail.com',
  },
  {
    type: 'phone',
    icon: PhoneIcon,
    text: '(+84) 784223858',
    href: 'tel:+84313728397',
  },
];

const ContactItem: React.FC<{ headerTop: HeaderTopProps }> = ({ headerTop }) => (
  <li>
    <a href={headerTop.href} className='flex items-center text-white text-[17px] group'>
      <div className='w-[40px] h-[40px] flex items-center justify-center bg-white rounded-full group-hover:bg-secondary duration-500 ease-in-out'>
        {headerTop.icon}
      </div>
      <span className='sr-only ml-[10px] group-hover:text-secondary duration-500 sm:not-sr-only'>{headerTop.text}</span>
    </a>
  </li>
);

function HeaderTop() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const avatarUrl = user?.avatar_url || user?.avatar_url;
  
  const fallbackUrl = `https://ui-avatars.com/api/?name=${user?.first_name || user?.username || 'Guest'}&background=f97316&color=fff&size=40`;

  return (
    <div className='bg-main text-white'>
      <LayoutContainer className='!px-4 !py-[15px] lg:!px-[80px]'>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center">
            <ul className='p-0 flex items-center gap-x-3 lg:gap-x-[50px]'>
              {contactInfo.map((item) => (
                <ContactItem key={item.type} headerTop={item} />
              ))}
            </ul>
          </div>

          <div className="flex shrink-0 items-center justify-end">
            {user ? (
              // *** ĐÃ ĐĂNG NHẬP → HIỆN AVATAR ***
              <Link to="/my-account" className='group relative'>
                <img
                  src={avatarUrl || fallbackUrl}
                  alt={user.username || 'User'}
                  // Style bo tròn, kích thước 35px
                  className='w-[35px] h-[35px] rounded-full object-cover border-2 border-white transition transform group-hover:scale-110 ease-in-out duration-300'
                />
              </Link>
            ) : (
              // CHƯA ĐĂNG NHẬP → BẤM ICON → ĐI TRANG /login
              <Link to="/login" className='group'>
                <FontAwesomeIcon
                  icon={faCircleUser}
                  className='text-[35px] hover:text-secondary ease-in-out duration-500 transition'
                />
              </Link>
            )}
          </div>
        </div>
      </LayoutContainer>
    </div>
  );
}

export default React.memo(HeaderTop);
