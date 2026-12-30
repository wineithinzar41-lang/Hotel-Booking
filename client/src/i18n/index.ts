import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './en/translation.json';
import mm from './mm/translation.json';

const stored = typeof window !== 'undefined' ? window.localStorage.getItem('luxestay.lang') : null;

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    mm: { translation: mm },
  },
  lng: stored === 'mm' ? 'mm' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
