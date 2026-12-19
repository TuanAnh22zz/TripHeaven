    import axios from 'axios'

    const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'
    const api = axios.create({
        baseURL: API_BASE_URL,
        headers: {
            "Content-Type": "application/json"
        },
      

    })
    

    api.interceptors.request.use(
        (config) => {
            // Use the active customer session first. A stale admin token can otherwise
            // override the JWT used by protected booking and payment endpoints.
            const token = localStorage.getItem('token') || sessionStorage.getItem('token') || localStorage.getItem('admin_token')
            if(token){
                config.headers['Authorization'] = `Bearer ${token}`
            }
            return config;

        },
        (error) => {
            return Promise.reject(error);
        }
    )

    export default api;
