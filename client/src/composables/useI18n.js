import { computed } from 'vue';
import { useStore } from 'vuex';
import { translateKey } from '@/plugins/i18n';

export function useI18n() {
  const store = useStore();
  const lang = computed(() => store.state.ui.language);
  const t = (key) => translateKey(lang.value, key);
  const toggleLanguage = () => {
    store.dispatch('ui/setLanguage', lang.value === 'en' ? 'ar' : 'en');
  };
  return { lang, t, toggleLanguage };
}
