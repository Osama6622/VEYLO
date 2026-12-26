import { computed } from 'vue';
import { useStore } from 'vuex';
import { translateKey } from '@/plugins/i18n';

export function useI18n() {
  const store = useStore();
  const lang = computed(() => store.state.ui.language);
  const isRtl = computed(() => lang.value === 'ar');
  const locale = computed(() => (lang.value === 'ar' ? 'ar-SA' : 'en-US'));
  const t = (key, params) => translateKey(lang.value, key, params);
  const setLanguage = (nextLang) => store.dispatch('ui/changeLanguage', nextLang);
  const toggleLanguage = () => setLanguage(lang.value === 'en' ? 'ar' : 'en');
  return { lang, isRtl, locale, t, toggleLanguage, setLanguage };
}
