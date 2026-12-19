import React, { useContext, useState } from "react";
import {useNavigate} from "react-router-dom"
import {useAuth } from "../context/AuthContext";

export const useLoginForm = () => {
    // useNavigate sẽ không được sử dụng trong hook này nữa
    // const navigate = useNavigate(); 

    const { login: contextLogin } = useAuth();

    const [formData, setFormData] = useState({
        email: "",
        password: "",
    })

    const [error, setError]  = useState<string | null>(null)
    const[isLoading, setIsLoading] = useState(false);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (error) {
            setError(null);
        }

        setFormData({...formData, [e.target.name]: e.target.value})
    }

    // *** THAY ĐỔI: Thay đổi kiểu trả về thành Promise<boolean> ***
    const handleSubmit = async (e: React.FormEvent, rememberMe = false): Promise<boolean> => {
        e.preventDefault();
        setError(null);
        setIsLoading(true)

        try {
            await contextLogin({ 
                username: formData.email, 
                password: formData.password 
            }, rememberMe);
            // navigate('/profile'); // <<< LOẠI BỎ ĐIỀU HƯỚNG TẠI ĐÂY
            return true; // <<< TRẢ VỀ TRUE KHI THÀNH CÔNG
        } catch (err: any){
            const errorMessage = err.response?.data?.message || "Đã có lỗi xảy ra. Vui lòng thử lại.";
            setError(errorMessage)
            return false; // <<< TRẢ VỀ FALSE KHI THẤT BẠI
        } finally {
            setIsLoading(false)
        }
    }

    return {
        formData,
        error,
        isLoading,
        handleChange,
        handleSubmit 
    }
}
