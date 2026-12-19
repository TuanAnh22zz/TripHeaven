// src/frontend/services/user.service.ts

import api from './api'; 
import { User} from '../types/user.types'; 
import { API_Response } from 'src/backend/src/common/interfaces';




export interface UpdateUserDto {
    first_name?: User['first_name'];
    last_name?: User['last_name'];
    phone?: User['phone'];
    address?: User['address'];
    avatar_url?: User['avatar_url'];
  
}


export interface ChangePasswordDto {
    currentPassword: string;
    newPassword: string;
}



export const getMe = async (): Promise<API_Response<User>> => {
    const response = await api.get<API_Response<User>>('/user/me'); 
    return response.data;
};

export const findOne = async (id: number): Promise<API_Response<User>> => {
    const response = await api.get<API_Response<User>>(`/user/${id}`);
    return response.data;
};

export const update = async (id: number, updateUserDto: UpdateUserDto): Promise<API_Response<User>> => {
    const response = await api.patch<API_Response<User>>(`/user/${id}`, updateUserDto);
    return response.data;
};

export const changePassword = async (id: number, passwords: ChangePasswordDto): Promise<API_Response<null>> => {
    const response = await api.patch<API_Response<null>>(`/user/${id}/change-password`, passwords); 
    return response.data;
};

export const remove = async (id: number): Promise<API_Response<null>> => {
    const response = await api.delete<API_Response<null>>(`/user/${id}`);
    return response.data;
};


const userService = {
    getMe,
    findOne,
    update,
    changePassword,
    remove,
};

export default userService;