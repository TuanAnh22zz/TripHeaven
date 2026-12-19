// src/frontend/Components/Account/FormLogin.tsx

import { memo, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom"; // <<< IMPORT MỚI
import LayoutContainer from "../../Components/All/LayoutContainer";
//@ts-ignore
import { useLoginForm } from "../../hook/useLoginForm";
import ErrorMessage from "../../Components/All/ErrorMessage";
import { useAuth } from "../../context/AuthContext";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEye, faEyeSlash } from "@fortawesome/free-solid-svg-icons";


declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
                theme: "outline" | "filled_blue";
                shape:  "rectangle" | "pill" | "square";
                logo_alignment: "left" | "center";
                locale: string;
            }
          ) => void;
        };
      };
    };
  }

 interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID: string;
  readonly VITE_API_BASE_URL: string;
}
}

// Định nghĩa lại kiểu Props chuẩn mà FormLogin/Signup/Reset mong đợi
type AuthScreen = "login" | "signup" | "reset"; // Có thể định nghĩa ở file types chung

type AuthFormPageProps = {
    toggleChange: (value: AuthScreen) => void; 
};

function FormLogin ({toggleChange}: AuthFormPageProps) {
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const [rememberMe, setRememberMe] = useState(false);
    const navigate = useNavigate(); // <<< SỬ DỤNG useNavigate
    const location = useLocation(); // <<< SỬ DỤNG useLocation (Nếu cần chuyển hướng về trang cũ)
    
    const { formData, error, isLoading, handleChange, handleSubmit} = useLoginForm(); 
    const googleButtonRef = useRef<HTMLDivElement>(null);

    const { loginWithGoogle } = useAuth();


    useEffect(() => {
        //@ts-ignore
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        if (!clientId) {
            console.error("Thiếu VITE_GOOGLE_CLIENT_ID trong src/frontend/.env");
            return;
        }

        let attempts = 0;
        let timeoutId = 0;

        const renderGoogleButton = () => {
            const googleId = window.google?.accounts.id;

            // Thư viện được tải async nên chờ nếu nó chưa sẵn sàng.
            if (!googleId) {
                if (attempts++ < 50) {
                    timeoutId = window.setTimeout(renderGoogleButton, 100);
                } else {
                    console.error("Không tải được Google Identity Services.");
                }
                return;
            }

            const buttonContainer = googleButtonRef.current;
            if (!buttonContainer) return;

            googleId.initialize({
                client_id: clientId,
                callback: (response) => {
                    if (response.credential) {
                        // Chưa gửi credential đến backend ở bước này.
                        void loginWithGoogle(response.credential, rememberMe).catch((error) => {
                        console.error("Đăng nhập Google thất bại:", error);
                        alert("Đăng nhập Google thất bại. Vui lòng thử lại.");
                        });                    }
                },
            });

            // Tránh render nút trùng trong React StrictMode khi chạy development.
            buttonContainer.innerHTML = "";
            googleId.renderButton(buttonContainer, {
                theme: "filled_blue",
                shape: "pill",
                logo_alignment: "left",
                locale: "vi",
            });
        };

        renderGoogleButton();
        return () => window.clearTimeout(timeoutId);
    }, [loginWithGoogle, rememberMe]);
    
    // --- HÀM XỬ LÝ SUBMIT ĐÃ SỬA ĐỔI ---
    const handleLoginSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        
        // Gọi handleSubmit từ hook (giả định trả về Promise<boolean>)
        const success = await handleSubmit(e, rememberMe); 
        
        if (success) {
        
            const from = (location.state as any)?.from || '/'; 
    
            navigate('/'); 
            
          
        }
    };


    return(
        <div>
           
            <LayoutContainer className="">
                
                
                <div className="bg-white drop-shadow-2xl animate-zoomIn">
                    <div className="px-[150px] py-[100px]">
                        <form onSubmit={handleLoginSubmit}> {/* <<< GỌI HÀM MỚI */}
                            <h2 className="text-[28px] mb-[30px] uppercase text-main font-[700]">Login</h2>
                            <div>
                                <label htmlFor="email">
                                    Email or username
                                    <span className="text-red-500">*</span>
                                </label>
                                <input type="text" name="email" id="email" placeholder="Email or username" required value={formData.email}   onChange={handleChange}  className="w-full solid border-[2px] px-[20px] py-[15px] mt-[10px] mb-[30px] focus:border-main  outline-none "/>
                            </div>
                           
                           <div>
                                <label htmlFor="password">
                                    Password
                                    <span className="text-red-500">*</span>
                                </label>
                                <div className="relative mt-[10px] mb-[30px]">
                                    <input
                                        type={isPasswordVisible ? "text" : "password"}
                                        name="password"
                                        id="password"
                                        placeholder="Password"
                                        value={formData.password}
                                        onChange={handleChange}
                                        className="w-full border-[2px] px-[20px] py-[15px] pr-12 focus:border-main outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setIsPasswordVisible((visible) => !visible)}
                                        aria-label={isPasswordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                                        aria-pressed={isPasswordVisible}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-main"
                                    >
                                        <FontAwesomeIcon icon={isPasswordVisible ? faEyeSlash : faEye} />
                                    </button>
                                </div>
                           </div>
                           <ErrorMessage message={error} />


                          
                            
                            <div className="grid grid-cols-2 py-[20px]">
                                <div className="flex justify-start">
                                    <input
                                        id="checkbox_remember"
                                        type="checkbox"
                                        checked={rememberMe}
                                        onChange={(event) => setRememberMe(event.target.checked)}
                                        className="w-4 h-4 text-white bg-gray-100 border-gray-300 rounded-sm cursor-pointer"
                                    />
                                    <label htmlFor="checkbox_remember" className="ms-2 text-[13px] font-medium text-black cursor-pointer">Remember me</label>
                                </div>
                                <div className="flex justify-end">
                                    <button type="button" className="text-[13px] hover:text-main" onClick={()=>toggleChange("reset")}>Forgot password ?</button>
                                </div>
                            </div>

                            <div>
                                    <button
                                        type="submit"
                                        disabled={isLoading}
                                        className="w-full py-[20px]  text-white  bg-main font-[700] text-[16px] rounded-lg  px-[35px] mt-[5px] relative cursor-pointer overflow-hidden uppercase group  duration-700"
                                    >
                                        <span className="z-10 relative">
                                            {isLoading ? 'Logging in...' : 'Log in'}
                                        </span>

                                        <div
                                            className="absolute w-full h-1/2 bg-[length:200%_100%] top-full left-0 animate-wave duration-300 group-hover:top-1/2"
                                            style={{
                                                backgroundImage: "url('/src/frontend/assets/images/wave-yellow.svg')",
                                            }}
                                        />
                                    </button>


                            </div>

                            <div className="my-6 flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
                                <span className="h-px flex-1 bg-gray-200" />
                                <span>Or login with</span>
                                <span className="h-px flex-1 bg-gray-200" />
                            </div>

                            <div className="mt-5  w-full  flex justify-center">
                                <div className="w-full mx-[300px] font-semibold uppercase text-xs tracking-[0.18em] text-gray-400" ref={googleButtonRef} />
                            </div>

                            <div className="flex gap-x-2 mt-[30px] justify-center text-gray-400 text-[16px]">
                                <span>Don't have an account?</span>
                                <button type="button" className="hover:text-main on" onClick={() => toggleChange("signup")}>
                                    Sign up
                                </button>
                            </div>
                           


                        </form>
                    </div>
                </div>
            </LayoutContainer>
        </div>
    );
}
export default memo(FormLogin);
