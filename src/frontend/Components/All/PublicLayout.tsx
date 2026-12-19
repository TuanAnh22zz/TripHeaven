
import React from 'react';
import { Outlet } from 'react-router-dom'; 

import HeaderTop from './HeaderTop'

import ScrollToTopButton from '../../hook/All/ScrollToTopButton';
import Header from './Header';
import Footer from './Footer';

export default function PublicLayout() {
  return (
    <div>
      <HeaderTop />
      <Header />
      
      <main>
        <Outlet />
      </main>

      <Footer />
      <ScrollToTopButton />
    </div>
  );
}