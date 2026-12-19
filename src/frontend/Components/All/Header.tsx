import { memo, FC, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
// @ts-ignore
import LogoImage from '../../assets/images/1-e1709277145445.png'
// @ts-ignore
import LayoutContainer from '../../Components/All/LayoutContainer';
import PopupSeach from '../Popup/PopupSeach';
import PopupInfo from '../Popup/PopupInfo';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {faBars, faMagnifyingGlass} from '@fortawesome/free-solid-svg-icons'
import { TourNavigation } from './TourNavigation';
import useOpenPopup from '../../hook/All/useOpenPopup';
import { OPEN_CHAT_POPUP_EVENT } from '../Chat/chat-popup-events';
interface HeaderProps {
    id: number,
    text: string
    link: string
}
const infoMenu: HeaderProps[] =  [
    {
        id: 1,
        text:'Trang chủ',
        link:"/"
    },
    {
        id: 2,
        text:'Giới thiệu',
        link:"/introduction"
    },
  
    {
        id: 3,
        text:'Bài viết',
        link:"/blog"
    },
    {
        id: 4,
        text:'Liên hệ',
        link:"/contact"
    },
    
]

interface RenderHeader { 
    header: HeaderProps
}   
   



const HeaderMenu: FC<RenderHeader> = ({header}) => (
    <li className=''>
        <Link to={header.link} className='flex text-[#1C1C1C] text-base lg:text-[20px] font-[700] hover:text-secondary transition duration-500'>{header.text}</Link>
    </li>
    
);

function Header () {
    
    const {open, toggleOpen} = useOpenPopup();
    const {open: openInfo, toggleOpen: toggleInfo} = useOpenPopup();
    const [initialPrompt, setInitialPrompt] = useState('');

    useEffect(() => {
        const openChatPopup = (event: Event) => {
            const prompt = (event as CustomEvent<{ prompt?: string }>).detail?.prompt?.trim() || '';
            setInitialPrompt(prompt);
            toggleOpen('open');
        };
        window.addEventListener(OPEN_CHAT_POPUP_EVENT, openChatPopup);
        return () => window.removeEventListener(OPEN_CHAT_POPUP_EVENT, openChatPopup);
    }, [toggleOpen]);

    const openBlankChat = () => {
        setInitialPrompt('');
        toggleOpen('open');
    };

    const closeChat = () => {
        setInitialPrompt('');
        toggleOpen('close');
    };

    return (
        <div className="py-[30px] bg-white">
        <LayoutContainer className='!px-4 !py-[10px] lg:!px-[80px]'>
        <div className="w-[100%] grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-3 lg:grid-cols-[1fr_3fr]">
                <div className="flex items-center">
                    <div className='img__logo'>
                        <Link to="/">
                            <img src={LogoImage} alt="logo_image" width={"220px"} height={"64px"} className="max-w-[160px] sm:max-w-[220px]" />
                        </Link>
                    </div>

                </div>

                <div className="contents lg:flex lg:items-center lg:justify-end">
                    <div className="col-span-2 row-start-2 flex items-center justify-center lg:col-auto">
                        <ul className='flex flex-wrap items-center justify-center gap-x-4 gap-y-2 lg:gap-x-8 lg:pr-8'>
                           {infoMenu.map((item) => (
                                <HeaderMenu
                                    key={item.id}
                                    header={item}
                                />
                           
                          
                           ))}      
                           <TourNavigation />
                        </ul> 
                    </div>
                    <div className="flex items-center col-start-2 row-start-1 justify-end gap-2 lg:gap-5">
                        <div className="search__button">
                            <button type="button" aria-label="Mở trợ lý AI" title="Mở trợ lý AI" className="h-11 w-11 rounded-full lg:h-[60px] lg:w-[60px] bg-main flex items-center justify-center hover:bg-secondary duration-700 ease-in-out" onClick={openBlankChat}>
                                 <FontAwesomeIcon icon={faMagnifyingGlass} className='text-white text-[20px] '/>
                            </button>
                        </div>
                        <div className="info_button">
                             <button className='h-11 w-11 rounded-full lg:h-[60px] lg:w-[60px] bg-main flex items-center justify-center hover:bg-secondary duration-700 ease-in-out' onClick={() => toggleInfo("open")}>
                                <FontAwesomeIcon icon={faBars} className='text-white text-[20px]' />
                            </button>   
                        </div>
                    </div>

                </div>
            </div>
        </LayoutContainer>
        {open==="open" && <PopupSeach initialPrompt={initialPrompt} onClose={closeChat}/>}
        {openInfo==="open" && <PopupInfo toggleOpen={toggleInfo}/>}
    </div>

    
    );
}
export default memo(Header);
