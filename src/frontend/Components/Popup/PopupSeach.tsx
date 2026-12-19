import { FC, memo } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {faXmark} from "@fortawesome/free-solid-svg-icons"
import ChatWidget from "../Chat/ChatWidget";

type ShowSearchPopup = {
    initialPrompt?: string,
    onClose: ()=>void
}
const PopupSearch: FC<ShowSearchPopup> = ({initialPrompt, onClose})=> {
    return(
            <div className="fixed inset-0 z-[9999] flex h-svh w-full items-center justify-center bg-slate-950/60 backdrop-blur-sm animate-slideInLeft">
                <button type="button" aria-label="Đóng trợ lý AI" title="Đóng trợ lý AI" className="absolute top-5 right-5 sm:top-10 sm:right-10 w-[48px] h-[48px] sm:w-[60px] sm:h-[60px] bg-main rounded-full flex justify-center items-center hover:bg-secondary duration-500 text-white" onClick={onClose}>
                        <FontAwesomeIcon icon={faXmark} size="xl"/>
                </button>
                <div className="animate-zoomIn">
                    <ChatWidget embedded initialPrompt={initialPrompt} onClose={onClose} />
                </div>
            
            </div>
    );
}
export default memo(PopupSearch)
