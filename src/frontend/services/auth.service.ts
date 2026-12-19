import { API_Response } from "src/backend/src/common/interfaces"
import type { User } from "../types/user.types"
import api from "./api"

export interface LoginCredentials {
   
    username: string
    password: string
}

export interface RegisterData {
    email: string
    password: string
    username: string
}

type LoginResponseData = {
    accessToken: string
    user: User;
}

export const login = async (credentials: LoginCredentials): Promise<API_Response<LoginResponseData>> => {
    const response = await api.post<API_Response<LoginResponseData>>('/auth/login', credentials)
    return response.data
}

export const googleLogin = async (
    credential: string
): Promise<API_Response<LoginResponseData>> => {
    const response = await api.post<API_Response<LoginResponseData>>(
        '/auth/google',
        { credential }
    );

    return response.data;
};

export const register = async (data: RegisterData): Promise<API_Response<null>> => {
    const response = await api.post<API_Response<null>>('/user/register', data)
    return response.data;
}

const authService = {
    login,
    register,
    googleLogin,
}

export default authService;