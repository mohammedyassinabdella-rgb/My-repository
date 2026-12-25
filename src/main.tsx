import { createRoot } from 'react-dom/client';
import '@fontsource/el-messiri/400.css';
import '@fontsource/el-messiri/500.css';
import '@fontsource/el-messiri/600.css';
import '@fontsource/el-messiri/700.css';
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/500.css';
import '@fontsource/ibm-plex-sans-arabic/600.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import './styles/base.css';
import './styles/showcase.css';
import './styles/shell.css';
import './styles/pages.css';
import './styles/overview.css';
import './styles/modals.css';
import './styles/account-curation.css';
import App from './App';

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);
