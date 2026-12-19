import {useEffect, useState} from 'react'
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {faArrowUp} from "@fortawesome/free-solid-svg-icons"

function ScrollToTopButton () {
    const [visible, setVisible] = useState(false)

   useEffect(() => {
        const toggleVisible = () => {
            if(window.scrollY > 200)    
            {
                setVisible(true)
            }
            else
            {
                setVisible(false)
            }
        }

        window.addEventListener('scroll', toggleVisible)
        return () => window.removeEventListener("scroll", toggleVisible);
   }, []);

   const scrollToTop = () => {
        window.scrollTo ({
            top: 0,
            behavior: 'smooth'
        })
   }

   return(  
                
                    <div onClick={scrollToTop} className={`fixed bottom-10 right-10 z-[1000] flex h-[70px] w-[70px] items-center justify-center group transition-opacity duration-500 ${visible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}>
                        <div className='absolute animate-spin_slow w-full h-full border-[2px] border-secondary border-dashed rounded-[50%] hover:border-main  transition ease-in-out duration-500'>
                            
                        </div>
                        <button type="button" aria-label="Cuộn lên đầu trang" className={`h-[60px] w-[60px] rounded-full bg-secondary transition duration-500 ease-in-out group-hover:bg-main`}>
                                <FontAwesomeIcon icon={faArrowUp} className="text-white" />
                        </button>
                        
                    </div>
            
               
              
            
  
);
}
export default ScrollToTopButton
