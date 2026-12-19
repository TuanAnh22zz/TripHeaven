import { memo, useState } from "react";
import LayoutContainer from "../../Components/All/LayoutContainer";
import { useRegisterForm } from "../../hook/useRegisterForm";
import ErrorMessage from "../All/ErrorMessage";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEye, faEyeSlash } from "@fortawesome/free-solid-svg-icons";


type AuthFormPage = {
    toggleChange: (value:"login" | "signup" | "reset") => void
}

function FormSignup ({toggleChange}:AuthFormPage) {
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);
    const { 
        formData, 
        error, 
        isLoading, 
        handleChange, 
        handleSubmit
    } = useRegisterForm();
    return(
        <div>
             <LayoutContainer className="">
                <div className="bg-white drop-shadow-2xl animate-zoomIn">
                    <div className="px-[150px] py-[100px]">
                        <form onSubmit={handleSubmit} noValidate>
                            <h2 className="text-[28px] mb-[30px] uppercase text-main font-[700]">Create an account</h2>
                            <div>
                                <label htmlFor="username">
                                    Username
                                    <span className="text-red-500">*</span>
                                </label>
                                <input type="text" name="username" id="username" required placeholder="Username" value={formData.username} onChange={handleChange} className="w-full solid border-[2px] px-[20px] py-[15px] mt-[10px] mb-[30px] focus:border-main  outline-none "/>
                            </div>

                            <div className="m">
                                <label htmlFor="email">
                                    Email
                                    <span className="text-red-500">*</span>
                                </label>
                                <input type="text" name="email" id="email" required placeholder="Email" value={formData.email} onChange={handleChange} className="w-full solid border-[2px] px-[20px] py-[15px] mt-[10px] mb-[30px] focus:border-main outline-none" />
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
                                        required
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

                            <div className="mt-[30px]">
                            <button type="submit" disabled={isLoading} className="w-full py-[20px]  text-white  bg-main font-[700] text-[16px] rounded-lg  px-[35px] mt-[5px] relative cursor-pointer overflow-hidden uppercase group  duration-700">
                                        <span className="z-10 relative">
                                            {isLoading ? 'Registering...' : 'Sign Up'}
                                        </span>

                                        <div
                                            className="absolute w-full h-1/2 bg-[length:200%_100%] top-full left-0 animate-wave duration-300 group-hover:top-1/2"
                                            style={{
                                                backgroundImage: "url('/src/frontend/assets/images/wave-yellow.svg')",
                                            }}
                                        />
                                    </button>
                            </div>

                            <div className="flex gap-x-2 mt-[30px] justify-center text-gray-400 text-[16px]">
                                <span>Have An Account?</span>
                                <button type="button" className="hover:text-main" onClick={()=>toggleChange("login")}>Log In</button>
                            </div>
                           


                        </form>
                       


                    </div>
                </div>
            </LayoutContainer>
        </div>
    );
}
export default memo(FormSignup)
