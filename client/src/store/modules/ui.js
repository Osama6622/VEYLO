import { applyLanguageDirection } from '@/plugins/i18n';

export default {
  namespaced: true,
  state: () => ({
    theme: localStorage.getItem('veylo_theme') || 'light',
    language: localStorage.getItem('veylo_lang') || 'en',
    toast: null,
  }),
  mutations: {
    SET_THEME(state, theme) {
      state.theme = theme;
      localStorage.setItem('veylo_theme', theme);
      document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
    },
    SET_LANGUAGE(state, lang) {
      state.language = lang;
      localStorage.setItem('veylo_lang', lang);
      applyLanguageDirection(lang);
    },
    SET_TOAST(state, toast) {
      state.toast = toast;
    },
  },
  actions: {
    initUI({ state, commit }) {
      commit('SET_THEME', state.theme);
      commit('SET_LANGUAGE', state.language);
    },
    setTheme({ commit }, theme) {
      commit('SET_THEME', theme);
    },
    toggleTheme({ state, commit }) {
      commit('SET_THEME', state.theme === 'dark' ? 'light' : 'dark');
    },
    setLanguage({ commit }, lang) {
      commit('SET_LANGUAGE', lang);
    },
    async changeLanguage({ commit, rootGetters, dispatch }, lang) {
      localStorage.setItem('veylo_lang_explicit', '1');
      commit('SET_LANGUAGE', lang);
      if (rootGetters['auth/isAuthenticated']) {
        try {
          await dispatch('auth/updateSettings', { language: lang }, { root: true });
        } catch {
          // Keep UI responsive even if backend sync fails temporarily
        }
      }
    },
    notify({ commit }, { message, variant = 'primary' }) {
      commit('SET_TOAST', { message, variant, id: Date.now() });
      setTimeout(() => commit('SET_TOAST', null), 3600);
    },
  },
};
