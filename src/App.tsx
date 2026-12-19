import { Route, Routes } from 'react-router-dom';
import React, { Suspense, lazy } from 'react'; // << Import Suspense và lazy
import { AuthProvider } from './frontend/context/AuthContext';


import HomePage from './frontend/pages/HomePage';
import Contact from './frontend/pages/Contact';
import Introduction from './frontend/pages/Introduction';
import Account from './frontend/pages/Account';
import Destination from './frontend/pages/Destination';
import ListDestinations from './frontend/pages/ListDestinations';
import DetailTrip from './frontend/pages/DetailTrip';
import Blog from './frontend/pages/Blog';
import DetailBlog from './frontend/pages/DetailBlog';
import Booking from './frontend/pages/Booking';


import HeaderTop from './frontend/Components/All/HeaderTop';
import Header from './frontend/Components/All/Header';
import Footer from './frontend/Components/All/Footer';
//@ts-ignore
import ScrollToTopButton from './frontend/hook/All/ScrollToTopButton';
import { Outlet } from 'react-router-dom';
import MyAccount from './frontend/pages/MyAccount';
import MyBookingsPage from './frontend/pages/MyBooking';
import ChatWidget from './frontend/Components/Chat/ChatWidget';
import PayOSPaymentReturn from './frontend/pages/PayOSPaymentReturn';

const AiTourLanding = lazy(() => import('./frontend/Components/AiTours/AiTourUi').then((page) => ({ default: page.AiTourLanding })));
const AiTourConversation = lazy(() => import('./frontend/Components/AiTours/AiTourConversation').then((page) => ({ default: page.AiTourConversation })));
const AiTourProgress = lazy(() => import('./frontend/Components/AiTours/AiTourProgress').then((page) => ({ default: page.AiTourProgress })));
const AiTourResult = lazy(() => import('./frontend/Components/AiTours/AiTourResult').then((page) => ({ default: page.AiTourResult })));
const MyAiTours = lazy(() => import('./frontend/Components/AiTours/AiTourResult').then((page) => ({ default: page.MyAiTours })));

const PublicLayout = () => (
    <div>
        <HeaderTop />
        <Header />
        <main>
            <Outlet /> 
        </main>
        <Footer />
        <ScrollToTopButton />
        <ChatWidget />
    </div>
);
// @ts-ignore 
const AdminLayout = lazy(() => import('./frontend/admin/layout/DefaultLayout.jsx'));
// @ts-ignore 
const Login = lazy(() => import('./frontend/admin/views/pages/login/Login.tsx'));
// @ts-ignore
const Register = lazy(() => import('./frontend/admin/views/pages/register/Register.jsx'));
// @ts-ignore
const Page404 = lazy(() => import('./frontend/admin/views/pages/page404/Page404.jsx'));


function App() {
    return (
        <AuthProvider>
            <Suspense fallback={<div className="text-center p-5 font-bold text-lg">Loading Page...</div>}>
                <Routes>
                    <Route path="/admin_login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/404" element={<Page404 />} />
                    <Route path="/admin/*" element={<AdminLayout />} />

                   
                    <Route path="/*" element={<PublicLayout />}>
                        <Route index element={<HomePage />} /> {/* Trang chủ */}
                        <Route path="introduction" element={<Introduction />} />
                        <Route path="blog" element={<Blog />} />
                        <Route path="contact" element={<Contact />} />
                        <Route path="destination" element={<Destination />} />
                        <Route path="destinations/:slug/tours" element={<ListDestinations />} />
                        <Route path="trip/:id" element={<DetailTrip />} />
                        <Route path="blogs/:id" element={<DetailBlog />} />
                        <Route path="login" element={<Account />} />
                        <Route path="my-account" element={<MyAccount />} />
                        <Route path="ai-tours" element={<AiTourLanding />} />
                        <Route path="ai-tours/new" element={<AiTourConversation />} />
                        <Route path="ai-tours/jobs/:jobId" element={<AiTourProgress />} />
                        <Route path="ai-tours/:tourId" element={<AiTourResult />} />
                        <Route path="my-ai-tours" element={<MyAiTours />} />
                        <Route path="my-bookings" element={<MyBookingsPage />} />
                        <Route path="booking" element={<Booking />} />
                        <Route path="payment/payos/return" element={<PayOSPaymentReturn />} />
                        <Route path="*" element={<div>404 - Page Not Found</div>} />
                    </Route>
                </Routes>
            </Suspense>
        </AuthProvider>
    );
}


export default App;
