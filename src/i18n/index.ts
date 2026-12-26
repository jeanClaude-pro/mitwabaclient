import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { store } from '../lib/storage'
import en from './en'
import fr from './fr'

export type Lang = 'fr' | 'en'
const saved = store.get('lang')
void i18n.use(initReactI18next).init({ resources: { fr: { translation: fr }, en: { translation: en } }, lng: saved === 'en' ? 'en' : 'fr', fallbackLng: 'fr', interpolation: { escapeValue: false }, returnNull: false })
document.documentElement.lang = i18n.language
i18n.on('languageChanged', (l) => { document.documentElement.lang = l })
export const setLang = (l: Lang) => { store.set('lang', l); void i18n.changeLanguage(l) }
/** The business default applies until this device has its own choice. */
export const applyDefaultLang = (l: Lang) => { if (!store.get('lang') && i18n.language !== l) void i18n.changeLanguage(l) }
export default i18n
