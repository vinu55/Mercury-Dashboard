import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './home.css';
import './marine.css';
import './land.css';
import './bioenergy.css';
import './solar-energy.css';
import './case-study.css';
import './calendar.css';
import './admin.css';
import './notifications.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

import './responsive.css';
