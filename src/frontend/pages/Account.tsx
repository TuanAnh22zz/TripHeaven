import { memo } from "react";
import { Link } from 'react-router-dom';
import Banner  from "../Components/All/Banner";
import AuthPage from "../Components/Account/AuthPage";


function Account() {
   
    return(
        <div>
            <Banner
                text1="TÀI KHOẢN"
                text2="TRANG CHỦ"
            />
            
            <AuthPage/>
            

            
           

        </div>
      
    );
}

export default memo(Account)