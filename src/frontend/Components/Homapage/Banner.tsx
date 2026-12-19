import { FormEvent, memo, useState } from 'react';
import Button from '../All/Button';
//@ts-ignore
import BannerBackgroundImage from '../../assets/images/hero2-bg.jpg'
import LayoutContainer from '../All/LayoutContainer';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowRight, faCompass, faLocationDot } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { OPEN_CHAT_POPUP_EVENT } from '../Chat/chat-popup-events';

export interface InfoBannerProps {
    sub_title: string,
    title: string,
    text: string,
    buttonText: string
}
const bannerInfo: InfoBannerProps[] = [
    {
        sub_title: 'Khám phá ngay',
        title: 'Hành trình thú vị đang chờ đợi',
        text: 'Chào mừng bạn đến với trang chủ của chúng tôi, nơi bạn có thể khám phá và trải nghiệm những chuyến du lịch tuyệt vời. Chúng tôi tự hào là một đơn vị hàng đầu trong ngành du lịch, mang đến cho bạn những trải nghiệm đáng nhớ và không thể quên.',
        buttonText: 'Xem thêm',
    }

]
    

function Banner() {
    const [prompt, setPrompt] = useState('');

    const openChat = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(OPEN_CHAT_POPUP_EVENT, { detail: { prompt: prompt.trim() } }));
    };

    return (
        <div className="bg-no-repeat w-full bg-cover bg-center"   style={{ backgroundImage: `url(${BannerBackgroundImage})` }}>
   
        <LayoutContainer className="!py-12 md:!py-20">
        <div className="flex flex-wrap items-center gap-y-10">
                <div className="flex w-full animate-slideInLeft md:mr-auto md:w-1/2">
                    <div className="">
                        <span className='mb-[15px] text-[20px] font-[700] text-[#4CAF50] sm:text-[24px]'>{bannerInfo[0].sub_title}</span>
                        <h2 className='mt-[15px] text-4xl font-[700] uppercase text-white sm:text-5xl lg:text-[64px]'>{bannerInfo[0].title}</h2>
                        <p className='mb-[30px] mt-[20px] pr-0 leading-[26px] text-white lg:mb-[40px] lg:pr-[100px]'>{bannerInfo[0].text} </p>
                        <div className='btn_wrapper'>
                            <Link to="/destination">
                                <Button>
                                    <span>
                                        {bannerInfo[0].buttonText}
                                    </span>
                                 
                                </Button>
                            </Link>
                        </div>
                    </div>

                </div>
                <div className="flex w-full animate-slideInRight items-center justify-end md:mr-auto md:w-1/2">
                    <div className="info__banner__right w-full max-w-[480px]">
                        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-950/10 sm:p-6">
                            <div className="mb-5 flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-main text-white">
                                    <FontAwesomeIcon icon={faCompass} />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-slate-800">Trip Heaven AI</p>
                                    <p className="mt-0.5 text-xs text-slate-500">Trợ lý lên kế hoạch du lịch</p>
                                </div>
                            </div>
                            <h3 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">Bạn muốn đi đâu?</h3>
                            <p className="mt-1.5 text-sm leading-5 text-slate-500">Nhập ý tưởng chuyến đi, AI sẽ giúp bạn tìm gợi ý phù hợp.</p>
                            <form onSubmit={openChat} className="mt-5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-main focus-within:bg-white focus-within:ring-2 focus-within:ring-main/10">
                                <input value={prompt} onChange={(event) => setPrompt(event.target.value)} type="text" maxLength={4000} placeholder="Ví dụ: Tour Đà Lạt 3 ngày..." aria-label="Nhập ý tưởng chuyến đi" className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-slate-700 outline-none placeholder:text-slate-400" />
                                <button type="submit" aria-label="Hỏi trợ lý AI" title="Hỏi trợ lý AI" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-main text-white transition hover:brightness-95">
                                    <FontAwesomeIcon icon={faArrowRight} />
                                </button>
                            </form>
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                                <span className="mr-1 text-[11px] text-slate-400">Gợi ý:</span>
                                <button type="button" onClick={() => setPrompt('Tìm tour Đà Lạt')} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition hover:border-main/40 hover:bg-main/5 hover:text-main">Tour Đà Lạt</button>
                                <button type="button" onClick={() => setPrompt('Gợi ý điểm đến cho gia đình')} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition hover:border-main/40 hover:bg-main/5 hover:text-main"><FontAwesomeIcon icon={faLocationDot} className="mr-1" />Đi cùng gia đình</button>
                            </div>
                        </div>
                    </div>
                   
                </div>
            </div>
        </LayoutContainer>

    </div>
    );

}
export default memo(Banner);
