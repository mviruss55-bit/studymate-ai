import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { StudyMateMotionProvider } from './animations/motion-system';
import OAuthConsent from './OAuthConsent';
import './styles.css';
import './liquid-glass-system.css';
import './responsive-fit.css';
import './ios27-liquid-glass.css';
import './ios27-chrome-reminders.css';
import './ios27-preferences.css';
import './chat-identity.css';
import './ios-standalone-shell.css';

const isOAuthConsent = window.location.pathname.replace(/\/+$/, '') === '/oauth/consent';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StudyMateMotionProvider>
      {isOAuthConsent ? <OAuthConsent /> : <App />}
    </StudyMateMotionProvider>
  </React.StrictMode>
);
