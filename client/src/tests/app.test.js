import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import store from '@/store';
import { translateKey } from '@/plugins/i18n';

describe('VEYLO Frontend Components, Vuex & i18n Tests', () => {
  it('renders VEYLO Human ID badge only for verified humans', () => {
    const verified = mount(HumanIdBadge, { props: { verified: true } });
    expect(verified.text()).toContain('Human ID');

    const unverified = mount(HumanIdBadge, { props: { verified: false } });
    expect(unverified.text()).toBe('');
  });

  it('renders VEYLO logo wordmark and SVG mark', () => {
    const wrapper = mount(VeyloLogo, { props: { size: 36, showWordmark: true } });
    expect(wrapper.find('svg').exists()).toBe(true);
    expect(wrapper.text()).toContain('VEYLO');
  });

  it('switches light/dark themes and English/Arabic RTL direction in Vuex', async () => {
    await store.dispatch('ui/setTheme', 'dark');
    expect(store.state.ui.theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    await store.dispatch('ui/setLanguage', 'ar');
    expect(store.state.ui.language).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');
    expect(translateKey('ar', 'tagline')).toBe('تواصل. شارك. انتمِ.');

    await store.dispatch('ui/setLanguage', 'en');
    expect(document.documentElement.dir).toBe('ltr');
  });
});
