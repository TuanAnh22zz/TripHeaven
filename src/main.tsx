import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux';
import '@fontsource/roboto/400.css';
import '@fontsource/roboto/500.css';
import '@fontsource/roboto/700.css';
// @ts-ignore
import store from './frontend/admin/store.js'

import React from 'react'
import App from './App'
import PopupSelectDay from './frontend/Components/Popup/PopupSelectDay'
import PopupQuantity from './frontend/Components/Popup/PopupQuantity'
import Booking from './frontend/pages/Booking'
import Blog from './frontend/pages/Blog'
//@ts-ignore
import './frontend/Styles/index.css'
import DetailTrip from './frontend/pages/DetailTrip'
import Overview from './frontend/Components/DetailTrip/Overview.js';
import ListDestination from './frontend/Components/Destination/ListDestination.js';
import Trips from './frontend/Components/ListDestination.jsx/Trips.js';
import ListDestinations from './frontend/pages/ListDestinations.js';
import Destination from './frontend/pages/Destination.js';
import PopupBooking from './frontend/Components/Popup/PopupBooking.js';


createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Provider store={store}>
        <App/>
      </Provider>
    </BrowserRouter>
  </StrictMode>,
)
