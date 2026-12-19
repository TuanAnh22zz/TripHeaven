    // src/pages/AuthPage.tsx (Giả định đường dẫn)

    import FormLogin from "../../Components/Account/FormLogin";
    import FormSignup from "../../Components/Account/FormSignup";
    import FormResetPassword from "../../Components/Account/FormResetPassword";
    import useAnimationLogin from "../../hook/Animation/useAnimationLogin";

    // Định nghĩa lại kiểu Props chuẩn mà FormLogin/Signup/Reset mong đợi
    type ToggleFunction = (value:("login" | "signup" | "reset")) => void;

    interface AuthFormPageProps {
        toggleChange: ToggleFunction;

    }


    const FormLoginComponent = FormLogin as React.FC<AuthFormPageProps>;
    const FormSignupComponent = FormSignup as React.FC<AuthFormPageProps>;
    const FormResetPasswordComponent = FormResetPassword as React.FC<AuthFormPageProps>;


    function AuthPage () {
        const {screen, toggleChange} = useAnimationLogin()
    
        return (
            <div>
                    {/* SỬ DỤNG CÁC COMPONENT ĐÃ ÉP KIỂU */}
                    {screen==="login" && <FormLoginComponent toggleChange={toggleChange}/>}
                    {screen==="signup" && <FormSignupComponent toggleChange={toggleChange}/>}
                    {screen==="reset" && <FormResetPasswordComponent toggleChange={toggleChange}/>}
            </div>
        );
    }
    export default AuthPage;