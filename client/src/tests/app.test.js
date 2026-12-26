import { describe, it, expect, beforeEach } from 'vitest';
import { mount } from '@vue/test-utils';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import PostComposer from '@/components/posts/PostComposer.vue';
import LandingView from '@/views/public/LandingView.vue';
import LoginView from '@/views/auth/LoginView.vue';
import SettingsView from '@/views/settings/SettingsView.vue';
import store from '@/store';
import router from '@/router';
import { messages, translateKey } from '@/plugins/i18n';

function collectKeyPaths(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (Array.isArray(v)) {
      keys.push(path);
    } else if (v && typeof v === 'object') {
      keys.push(...collectKeyPaths(v, path));
    } else {
      keys.push(path);
    }
  }
  return keys;
}

function getAtPath(obj, path) {
  return path.split('.').reduce((acc, part) => acc?.[part], obj);
}

describe('VEYLO Frontend Components, Vuex & i18n Tests', () => {
  beforeEach(async () => {
    await store.dispatch('ui/setLanguage', 'en');
  });

  it('renders VEYLO Human ID badge only for verified humans', () => {
    const verified = mount(HumanIdBadge, {
      props: { verified: true },
      global: { plugins: [store] },
    });
    expect(verified.text()).toContain('Human ID');

    const unverified = mount(HumanIdBadge, {
      props: { verified: false },
      global: { plugins: [store] },
    });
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

  it('maintains 1:1 key parity and non-empty values between EN and AR dictionaries', () => {
    const enKeys = collectKeyPaths(messages.en);
    const arKeys = collectKeyPaths(messages.ar);

    expect(enKeys.length).toBeGreaterThan(200);
    for (const key of enKeys) {
      const arVal = getAtPath(messages.ar, key);
      expect(arVal, `Missing or empty AR key: ${key}`).toBeDefined();
      if (typeof arVal === 'string') {
        expect(arVal.trim().length, `Empty AR string for key: ${key}`).toBeGreaterThan(0);
      } else if (Array.isArray(arVal)) {
        expect(arVal.length, `Empty AR array for key: ${key}`).toBeGreaterThan(0);
      }
    }
    for (const key of arKeys) {
      const enVal = getAtPath(messages.en, key);
      expect(enVal, `Extra AR key missing in EN: ${key}`).toBeDefined();
    }
  });

  it('interpolates {param} placeholders cleanly in EN and AR', () => {
    expect(translateKey('en', 'common.members', { count: 12 })).toBe('12 members');
    expect(translateKey('ar', 'common.members', { count: 12 })).toBe('12 عضو');
    expect(translateKey('ar', 'composer.optionN', { n: 2 })).toBe('الخيار 2');
  });

  it('renders localized Arabic copy across key pages and components', async () => {
    await store.dispatch('ui/setLanguage', 'ar');
    await router.push('/settings/language');
    await router.isReady();

    const badge = mount(HumanIdBadge, {
      props: { verified: true },
      global: { plugins: [store] },
    });
    expect(badge.text()).toContain('هوية إنسانية');

    const landing = mount(LandingView, {
      global: { plugins: [store, router] },
    });
    expect(landing.text()).toContain('تواصل. شارك.');
    expect(landing.text()).toContain('انتمِ.');
    expect(landing.text()).toContain('إنشاء حساب موثّق');

    const login = mount(LoginView, {
      global: { plugins: [store, router] },
    });
    expect(login.text()).toContain('مرحباً بعودتك');
    expect(login.text()).toContain('تسجيل الدخول');

    const composer = mount(PostComposer, {
      global: { plugins: [store] },
    });
    expect(composer.text()).toContain('نشر');
    expect(composer.find('textarea').attributes('placeholder')).toContain('شارك فكرة');

    const settings = mount(SettingsView, {
      global: { plugins: [store, router] },
    });
    expect(settings.text()).toContain('إعدادات الحساب');
    expect(settings.text()).toContain('اللغة (EN/AR)');
    expect(settings.text()).toContain('البيانات وGDPR');
  });
});
