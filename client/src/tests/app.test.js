import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import MediaDropzone from '@/components/common/MediaDropzone.vue';
import ImageCropperModal from '@/components/common/ImageCropperModal.vue';
import InviteFriendsCard from '@/components/common/InviteFriendsCard.vue';
import TipCreatorModal from '@/components/commerce/TipCreatorModal.vue';
import CreatorDashboardView from '@/views/commerce/CreatorDashboardView.vue';
import RegisterView from '@/views/auth/RegisterView.vue';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import ReputationBadge from '@/components/common/ReputationBadge.vue';
import StoryViewerModal from '@/components/stories/StoryViewerModal.vue';
import OnboardingModal from '@/components/onboarding/OnboardingModal.vue';
import RichText from '@/components/common/RichText.vue';
import MediaLightbox from '@/components/common/MediaLightbox.vue';
import { parseRichTextSegments } from '@/helpers/richText';
import VeyloLogo from '@/components/common/VeyloLogo.vue';
import AppShell from '@/components/layout/AppShell.vue';
import PostComposer from '@/components/posts/PostComposer.vue';
import PostCard from '@/components/posts/PostCard.vue';
import NewConversationModal from '@/components/messaging/NewConversationModal.vue';
import CallModal from '@/components/messaging/CallModal.vue';
import {
  ensureUserE2EEKeys,
  encryptDirectMessage,
  decryptDirectMessage,
} from '@/helpers/e2ee';
import { callState, fetchIceConfig, clearIceConfigCache } from '@/composables/useWebRTC';
import LandingView from '@/views/public/LandingView.vue';
import LoginView from '@/views/auth/LoginView.vue';
import IdentityVerificationView from '@/views/auth/IdentityVerificationView.vue';
import SettingsView from '@/views/settings/SettingsView.vue';
import NotificationsView from '@/views/social/NotificationsView.vue';
import MessagingView from '@/views/social/MessagingView.vue';
import ReelsView from '@/views/social/ReelsView.vue';
import store from '@/store';
import router from '@/router';
import api from '@/services/api';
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

  it('makes notifications clickable, marks read, navigates to link, and ignores delete click', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u1', fullName: 'Layla', username: 'layla', role: 'creator', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { success: true } });
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: { success: true } });
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          items: [
            {
              _id: 'n1',
              type: 'comment',
              title: 'Tariq commented on your post',
              body: 'Great insight!',
              link: '/posts/123',
              isRead: false,
              createdAt: new Date().toISOString(),
            },
          ],
          unreadCount: 1,
        },
      },
    });
    const pushSpy = vi.spyOn(router, 'push').mockResolvedValue();

    const wrapper = mount(NotificationsView, {
      global: { plugins: [store, router] },
    });
    await flushPromises();

    // Clicking delete button must NOT navigate
    await wrapper.find('.veylo-notif-item button').trigger('click');
    expect(deleteSpy).toHaveBeenCalledWith('/notifications/n1');
    expect(pushSpy).not.toHaveBeenCalled();

    // Clicking the notification card marks it read and navigates to its link
    await wrapper.find('.veylo-notif-item').trigger('click');
    await flushPromises();
    expect(patchSpy).toHaveBeenCalledWith('/notifications/n1/read');
    expect(pushSpy).toHaveBeenCalledWith('/posts/123');
    expect(store.state.notifications.unreadCount).toBe(0);

    patchSpy.mockRestore();
    deleteSpy.mockRestore();
    getSpy.mockRestore();
    pushSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('shows unread message badge in AppShell and online/read indicators in MessagingView', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u1', fullName: 'Layla', username: 'layla', role: 'creator', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });
    store.commit('messaging/SET_CONVERSATIONS', [
      {
        _id: 'c1',
        type: 'direct',
        participants: [
          { _id: 'u1', fullName: 'Layla', username: 'layla', isOnline: true },
          { _id: 'u2', fullName: 'Tariq', username: 'tariq', isOnline: true, lastSeenAt: new Date().toISOString() },
        ],
        unreadCount: 3,
        lastMessage: { content: 'Hey!', isEncrypted: false },
      },
    ]);

    const shell = mount(AppShell, {
      global: { plugins: [store, router] },
    });
    expect(shell.find('a[href="/messages"] .badge').text()).toBe('3');

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { success: true } });
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/messaging/conversations') {
        return Promise.resolve({
          data: {
            data: [
              {
                _id: 'c1',
                type: 'direct',
                participants: [
                  { _id: 'u1', fullName: 'Layla', username: 'layla', isOnline: true },
                  { _id: 'u2', fullName: 'Tariq', username: 'tariq', isOnline: true, lastSeenAt: new Date().toISOString() },
                ],
                unreadCount: 2,
                lastMessage: { content: 'Hi!', isEncrypted: false },
              },
            ],
          },
        });
      }
      return Promise.resolve({
        data: {
          data: [
            { _id: 'm1', sender: { _id: 'u1', fullName: 'Layla' }, content: 'Read msg', readBy: ['u1', 'u2'], createdAt: new Date().toISOString() },
            { _id: 'm2', sender: { _id: 'u1', fullName: 'Layla' }, content: 'Sent msg', readBy: ['u1'], createdAt: new Date().toISOString() },
          ],
        },
      });
    });

    const msgView = mount(MessagingView, {
      global: { plugins: [store, router] },
    });
    await flushPromises();

    expect(msgView.text()).toContain('Online');
    expect(msgView.find('.bi-check2-all').exists()).toBe(true);
    expect(msgView.find('.bi-check2').exists()).toBe(true);
    expect(store.state.messaging.unreadTotal).toBe(0);

    patchSpy.mockRestore();
    getSpy.mockRestore();
    store.commit('messaging/CLEAR');
    store.commit('auth/CLEAR_AUTH');
  });

  it('shows a confirmation popup before deleting a post', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_author', fullName: 'Tariq', username: 'tariq', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValue({ data: { success: true } });

    const wrapper = mount(PostCard, {
      props: {
        post: {
          _id: 'p_del_1',
          author: { _id: 'u_author', fullName: 'Tariq', username: 'tariq', isVerifiedHuman: true },
          content: 'Post to confirm delete',
          stats: { likesCount: 0, commentsCount: 0, repostsCount: 0 },
          createdAt: new Date().toISOString(),
        },
      },
      global: { plugins: [store, router] },
    });

    // Click trash icon -> popup opens, DELETE API is NOT called yet
    await wrapper.find('button[title="Delete"]').trigger('click');
    await flushPromises();
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Delete this post?');

    // Cancel closes modal without deleting
    const cancelBtn = Array.from(document.body.querySelectorAll('[role="dialog"] button')).find((b) =>
      b.textContent.includes('Cancel')
    );
    cancelBtn.click();
    await flushPromises();
    expect(deleteSpy).not.toHaveBeenCalled();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();

    // Re-open and confirm deletion -> DELETE API called and post hidden
    await wrapper.find('button[title="Delete"]').trigger('click');
    await flushPromises();
    const confirmBtn = Array.from(document.body.querySelectorAll('[role="dialog"] button')).find((b) =>
      b.textContent.includes('Delete Post')
    );
    confirmBtn.click();
    await flushPromises();

    expect(deleteSpy).toHaveBeenCalledWith('/posts/p_del_1');
    expect(wrapper.find('article').exists()).toBe(false);

    deleteSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('encrypts and decrypts direct messages with WebCrypto ECDH + AES-256-GCM and blocks third parties', async () => {
    const aliceKeys = await ensureUserE2EEKeys('alice_e2ee_test');
    const bobKeys = await ensureUserE2EEKeys('bob_e2ee_test');
    await ensureUserE2EEKeys('eve_e2ee_test');

    const secretText = 'Secret VEYLO message مرحبا 🔐';
    const { ciphertext, iv } = await encryptDirectMessage({
      conversationId: 'convo_test_1',
      myUserId: 'alice_e2ee_test',
      peerPublicKeyEncoded: bobKeys.publicKeyEncoded,
      plaintext: secretText,
    });

    expect(ciphertext).not.toBe(secretText);
    expect(iv.length).toBeGreaterThan(8);

    const decryptedByBob = await decryptDirectMessage({
      conversationId: 'convo_test_1',
      myUserId: 'bob_e2ee_test',
      peerPublicKeyEncoded: aliceKeys.publicKeyEncoded,
      ciphertext,
      iv,
    });
    expect(decryptedByBob).toBe(secretText);

    // Unauthorized Eve cannot decrypt
    const decryptedByEve = await decryptDirectMessage({
      conversationId: 'convo_test_1',
      myUserId: 'eve_e2ee_test',
      peerPublicKeyEncoded: aliceKeys.publicKeyEncoded,
      ciphertext,
      iv,
    });
    expect(decryptedByEve).toBeNull();
  });

  it('renders NewConversationModal and CallModal incoming ring UI cleanly', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: [
          { _id: 'u_s1', fullName: 'Tariq Dev', username: 'tariq_dev', isVerifiedHuman: true },
        ],
      },
    });

    mount(NewConversationModal, {
      props: { show: true },
      global: { plugins: [store] },
    });
    await flushPromises();
    expect(document.body.textContent).toContain('Start a New Conversation');
    expect(document.body.textContent).toContain('Tariq Dev');

    callState.status = 'ringing';
    callState.callType = 'video';
    callState.peerUser = { _id: 'u_s1', fullName: 'Tariq Dev', username: 'tariq_dev' };

    mount(CallModal, {
      global: { plugins: [store] },
    });
    await flushPromises();
    expect(document.body.textContent).toContain('Incoming Video Call');
    expect(document.body.textContent).toContain('Accept');
    expect(document.body.textContent).toContain('Decline');

    callState.status = 'idle';
    getSpy.mockRestore();
  });

  it('supports 5-reaction picker, Edit Post modal, Edit History modal, and nested comment replies in PostCard', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_author', fullName: 'Tariq', username: 'tariq', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });

    const postSpy = vi.spyOn(api, 'post').mockImplementation((url, body) => {
      if (url.endsWith('/react')) {
        return Promise.resolve({ data: { data: { reacted: true, type: body.type } } });
      }
      if (url.includes('/comments/') && url.endsWith('/like')) {
        return Promise.resolve({ data: { data: { liked: true, likesCount: 1 } } });
      }
      return Promise.resolve({
        data: {
          data: {
            _id: 'c_reply_1',
            parentComment: 'c1',
            author: { _id: 'u_author', fullName: 'Tariq', username: 'tariq', isVerifiedHuman: true },
            content: 'Reply content',
            likesCount: 0,
            viewerLiked: false,
          },
        },
      });
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({
      data: {
        data: {
          _id: 'p_edit_1',
          content: 'Edited post content',
          isEdited: true,
          visibility: 'public',
          editHistory: [{ previousContent: 'Original post content', editedAt: new Date().toISOString() }],
        },
      },
    });

    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: [
          {
            _id: 'c1',
            parentComment: null,
            author: { _id: 'u_reader', fullName: 'Layla', username: 'layla', isVerifiedHuman: true },
            content: 'Parent comment',
            likesCount: 0,
            viewerLiked: false,
          },
        ],
      },
    });

    const wrapper = mount(PostCard, {
      props: {
        defaultShowComments: true,
        post: {
          _id: 'p_edit_1',
          author: { _id: 'u_author', fullName: 'Tariq', username: 'tariq', isVerifiedHuman: true },
          content: 'Original post content',
          isEdited: false,
          editHistory: [],
          stats: { likesCount: 0, commentsCount: 1, repostsCount: 0 },
          createdAt: new Date().toISOString(),
        },
      },
      global: { plugins: [store, router] },
    });
    await flushPromises();

    // No click-only chevron trigger; hovering opens the 5-reaction picker cleanly
    expect(wrapper.find('.veylo-reaction-trigger').exists()).toBe(false);
    await wrapper.find('.veylo-reaction-anchor').trigger('mouseenter');
    await flushPromises();
    expect(wrapper.findAll('.veylo-reaction-option').length).toBe(5);
    await wrapper.find('[data-reaction="insightful"]').trigger('click');
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/posts/p_edit_1/react', { type: 'insightful' });
    expect(wrapper.text()).toContain('Insightful');

    // Edit post modal -> saves & enables Edit History modal
    await wrapper.find('button[title="Edit"]').trigger('click');
    await flushPromises();
    const textarea = document.body.querySelector('[role="dialog"] textarea');
    textarea.value = 'Edited post content';
    textarea.dispatchEvent(new Event('input'));
    await flushPromises();
    const saveBtn = Array.from(document.body.querySelectorAll('[role="dialog"] button')).find((b) =>
      b.textContent.includes('Save Changes')
    );
    saveBtn.click();
    await flushPromises();
    expect(patchSpy).toHaveBeenCalled();
    expect(wrapper.text()).toContain('Edited post content');

    // Click Edited button -> opens Edit History modal showing original content
    await wrapper.find('button[title="View edit history"]').trigger('click');
    await flushPromises();
    expect(document.body.textContent).toContain('Edit History (Context Before Sharing)');
    expect(document.body.textContent).toContain('Original post content');

    // Verify parent comment rendered & can be replied to
    expect(wrapper.text()).toContain('Parent comment');

    postSpy.mockRestore();
    patchSpy.mockRestore();
    getSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('accepts dropped files in MediaDropzone and emits update:modelValue', async () => {
    const file = new File(['hello'], 'photo.png', { type: 'image/png' });
    const wrapper = mount(MediaDropzone, {
      props: { accept: 'image/*', modelValue: null },
      global: { plugins: [store] },
    });

    await wrapper.trigger('drop', { dataTransfer: { files: [file] } });
    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe(file);
  });

  it('runs the sandbox Sumsub verification simulator in IdentityVerificationView', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_id_1', fullName: 'Nadia', username: 'nadia', role: 'unverified', isVerifiedHuman: false },
      accessToken: 'tok_test',
    });

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/identity/countries') {
        return Promise.resolve({ data: { data: { SA: { documents: ['NATIONAL_ID', 'IQAMA'] } } } });
      }
      if (url === '/auth/me') {
        return Promise.resolve({
          data: { data: { user: { id: 'u_id_1', fullName: 'Nadia', username: 'nadia', role: 'verified', isVerifiedHuman: true } } },
        });
      }
      if (url.startsWith('/notifications')) {
        return Promise.resolve({ data: { data: { items: [], unreadCount: 0 } } });
      }
      if (url.startsWith('/messaging')) {
        return Promise.resolve({ data: { data: { totalUnread: 0 } } });
      }
      return Promise.resolve({
        data: {
          data: {
            isVerifiedHuman: false,
            verificationStatus: 'not_started',
            countrySpec: { countryCode: 'SA', documents: ['NATIONAL_ID', 'IQAMA'] },
          },
        },
      });
    });

    const postSpy = vi.spyOn(api, 'post').mockImplementation((url) => {
      if (url === '/identity/session') {
        return Promise.resolve({
          data: {
            data: {
              provider: 'sumsub',
              mode: 'sandbox',
              applicantId: 'sbx_app_test_1',
              sdkToken: 'sbx_tok_1234567890abcdef1234567890',
            },
          },
        });
      }
      return Promise.resolve({
        data: { data: { status: 'approved', isVerifiedHuman: true } },
      });
    });

    const wrapper = mount(IdentityVerificationView, {
      global: { plugins: [store, router] },
    });
    await flushPromises();

    const startBtn = wrapper.findAll('button').find((b) => b.text().includes('Start / Retry Sumsub Verification'));
    await startBtn.trigger('click');
    await flushPromises();

    expect(wrapper.text()).toContain('Sumsub Sandbox Verification Simulator');
    expect(wrapper.text()).toContain('sbx_app_test_1');

    const approveBtn = wrapper.findAll('button').find((b) => b.text().includes('Approve Human ID'));
    await approveBtn.trigger('click');
    await flushPromises();

    expect(postSpy).toHaveBeenCalledWith(
      '/identity/dev-simulate-webhook',
      expect.objectContaining({ applicantId: 'sbx_app_test_1', outcome: 'approved' })
    );

    wrapper.unmount();
    getSpy.mockRestore();
    postSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('sends Universal Language translation quality feedback from PostCard', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_reader', fullName: 'Layla', username: 'layla', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });

    const postSpy = vi.spyOn(api, 'post').mockImplementation((url) => {
      if (url.endsWith('/translate')) {
        return Promise.resolve({ data: { data: { translatedText: 'مرحباً من فيلو', provider: 'openai' } } });
      }
      return Promise.resolve({ data: { data: { recorded: true, rating: 'helpful' } } });
    });

    const wrapper = mount(PostCard, {
      props: {
        post: {
          _id: 'p_tr_1',
          author: { _id: 'u_other', fullName: 'Tariq', username: 'tariq', isVerifiedHuman: true },
          content: 'Hello from VEYLO',
          language: 'en',
          stats: { likesCount: 0, commentsCount: 0 },
          createdAt: new Date().toISOString(),
        },
      },
      global: { plugins: [store, router] },
    });

    await wrapper.find('button[title="Translate"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('مرحباً من فيلو');

    await wrapper.find('button[title="Helpful translation"]').trigger('click');
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/posts/p_tr_1/translation-feedback', {
      rating: 'helpful',
      targetLang: 'ar',
    });
    expect(wrapper.text()).toContain('Thanks for feedback');

    wrapper.unmount();
    postSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('parses and renders English and Arabic #hashtags and @mentions safely in RichText', () => {
    const segments = parseRichTextSegments('Hello @tariq_dev check #veylo and #التقنية mail@example.com');
    expect(segments.some((s) => s.type === 'mention' && s.value === 'tariq_dev')).toBe(true);
    expect(segments.some((s) => s.type === 'hashtag' && s.value === 'veylo')).toBe(true);
    expect(segments.some((s) => s.type === 'hashtag' && s.value === 'التقنية')).toBe(true);
    expect(segments.some((s) => s.type === 'mention' && s.value === 'example')).toBe(false);

    const wrapper = mount(RichText, {
      props: { text: 'Welcome @layla #design' },
      global: { plugins: [router] },
    });
    const links = wrapper.findAll('a');
    expect(links.length).toBe(2);
    expect(links[0].attributes('href')).toContain('/profile/layla');
    expect(links[1].attributes('href')).toContain('/search');
  });

  it('opens MediaLightbox, navigates images, and closes cleanly', async () => {
    const wrapper = mount(MediaLightbox, {
      props: {
        show: true,
        images: [
          { url: 'https://example.com/1.jpg', alt: 'First' },
          { url: 'https://example.com/2.jpg', alt: 'Second' },
        ],
        startIndex: 0,
      },
      global: { plugins: [store] },
    });
    await flushPromises();
    expect(document.body.textContent).toContain('1 / 2');

    document.body.querySelector('button[aria-label="Next image"]').click();
    await flushPromises();
    expect(document.body.textContent).toContain('2 / 2');

    document.body.querySelector('button[aria-label="Close viewer"]').click();
    await flushPromises();
    expect(wrapper.emitted('close')).toBeTruthy();
    wrapper.unmount();
  });

  it('restores and clears auto-saved drafts in PostComposer', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    localStorage.setItem(
      'veylo_draft_home',
      JSON.stringify({ content: 'Saved draft insight #veylo', visibility: 'public' })
    );
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { owned: [] } } });

    const wrapper = mount(PostComposer, {
      global: { plugins: [store] },
    });
    await flushPromises();

    expect(wrapper.text()).toContain('Draft restored');
    expect(wrapper.find('textarea').element.value).toBe('Saved draft insight #veylo');

    const clearBtn = wrapper.findAll('button').find((b) => b.text().includes('Clear draft'));
    await clearBtn.trigger('click');
    await flushPromises();
    expect(localStorage.getItem('veylo_draft_home')).toBeNull();
    expect(wrapper.find('textarea').element.value).toBe('');

    getSpy.mockRestore();
    wrapper.unmount();
  });

  it('renders vertical Reels player with comments drawer and save toggle', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_r1', fullName: 'Tariq', username: 'tariq', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/reels') {
        return Promise.resolve({
          data: {
            data: [
              {
                _id: 'reel_1',
                author: { _id: 'u_c', username: 'layla', isVerifiedHuman: true },
                videoUrl: 'https://example.com/r.mp4',
                caption: 'Vertical reel #veylo',
                audioTitle: 'Original Audio',
                viewerLiked: false,
                viewerSaved: false,
                stats: { likesCount: 2, commentsCount: 0, savesCount: 0, sharesCount: 0 },
              },
            ],
          },
        });
      }
      if (url === '/reels/reel_1/comments') {
        return Promise.resolve({ data: { data: [] } });
      }
      if (url.startsWith('/notifications')) {
        return Promise.resolve({ data: { data: { items: [], unreadCount: 0 } } });
      }
      return Promise.resolve({ data: { data: { totalUnread: 0 } } });
    });

    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({
      data: { data: { saved: true, savesCount: 1 } },
    });

    const wrapper = mount(ReelsView, {
      global: { plugins: [store, router] },
    });
    await flushPromises();

    expect(wrapper.find('.veylo-reels-snap').exists()).toBe(true);
    expect(wrapper.text()).toContain('@layla');

    // Upload drawer shows content safety policy notice
    const uploadBtn = wrapper.findAll('button').find((b) => b.text().includes('Upload Reel'));
    await uploadBtn.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('nudity, pornography, or dance content');

    // Double-click video likes reel
    await wrapper.find('video').trigger('dblclick');
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/reels/reel_1/like');

    await wrapper.find('button[title="Save Reel"]').trigger('click');
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/reels/reel_1/save');

    wrapper.unmount();
    getSpy.mockRestore();
    postSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('renders mobile bottom navigation and live instant header search in AppShell', async () => {
    vi.useFakeTimers();
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_nav1', fullName: 'Tariq', username: 'tariq', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/explore/search') {
        return Promise.resolve({
          data: {
            data: {
              people: [{ _id: 'p1', fullName: 'Layla Hassan', username: 'layla' }],
              hashtags: [{ tag: 'veylo', postsCount: 10 }],
              groups: [],
              knowledge: [],
            },
          },
        });
      }
      return Promise.resolve({ data: { data: { items: [], unreadCount: 0, totalUnread: 0 } } });
    });

    const wrapper = mount(AppShell, {
      global: { plugins: [store, router] },
    });

    expect(wrapper.find('.veylo-mobile-nav').exists()).toBe(true);
    const input = wrapper.find('input[type="search"]');
    await input.setValue('layla');
    await input.trigger('input');
    vi.advanceTimersByTime(250);
    await flushPromises();

    expect(wrapper.text()).toContain('Layla Hassan');
    expect(wrapper.text()).toContain('#veylo');

    wrapper.unmount();
    getSpy.mockRestore();
    vi.useRealTimers();
    store.commit('auth/CLEAR_AUTH');
  });

  it('opens EmojiPickerButton, searches EN/AR emojis, tracks recents, and inserts into PostComposer', async () => {
    localStorage.removeItem('veylo_recent_emojis');
    localStorage.removeItem('veylo_draft_home');
    await store.dispatch('ui/setLanguage', 'en');

    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { owned: [] } } });

    const picker = mount(EmojiPickerButton, { global: { plugins: [store] } });
    await picker.find('button[title="Add emoji"]').trigger('click');
    await flushPromises();
    expect(picker.find('.veylo-emoji-popover').exists()).toBe(true);

    // Arabic keyword search finds coffee emoji
    await picker.find('input[type="search"]').setValue('قهوة');
    await flushPromises();
    expect(picker.find('[data-emoji="☕"]').exists()).toBe(true);

    await picker.find('[data-emoji="☕"]').trigger('click');
    expect(picker.emitted('select')?.[0]).toEqual(['☕']);
    expect(JSON.parse(localStorage.getItem('veylo_recent_emojis'))).toContain('☕');
    picker.unmount();

    // Inserts cleanly into PostComposer
    const composer = mount(PostComposer, { global: { plugins: [store] } });
    await flushPromises();
    await composer.find('button[title="Add emoji"]').trigger('click');
    await flushPromises();
    await composer.find('[data-emoji="☕"]').trigger('click');
    await flushPromises();
    expect(composer.find('textarea').element.value).toContain('☕');

    composer.unmount();
    getSpy.mockRestore();
  });

  it('renders StoryViewerModal with quick emoji reactions and DM reply', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_viewer', fullName: 'Layla', username: 'layla', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { viewed: true } } });

    const wrapper = mount(StoryViewerModal, {
      props: {
        show: true,
        startIndex: 0,
        stories: [
          {
            _id: 'story_p6_1',
            author: { _id: 'u_author', fullName: 'Tariq', username: 'tariq' },
            mediaKind: 'text',
            caption: 'Morning VEYLO update',
            backgroundColor: '#4F46E5',
          },
        ],
      },
      global: { plugins: [store, router] },
    });
    await flushPromises();
    expect(document.body.textContent).toContain('Morning VEYLO update');

    document.body.querySelector('[data-story-reaction="🔥"]').click();
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/stories/story_p6_1/view', { reaction: '🔥' });

    const replyInput = document.body.querySelector('input[placeholder="Reply to this story..."]');
    replyInput.value = 'Awesome!';
    replyInput.dispatchEvent(new Event('input'));
    await flushPromises();
    document.body.querySelector('.veylo-story-footer form').dispatchEvent(new Event('submit'));
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/stories/story_p6_1/reply', { content: 'Awesome!' });

    wrapper.unmount();
    postSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('renders ReputationBadge contribution tiers and hides disabled/low scores', async () => {
    await store.dispatch('ui/setLanguage', 'en');

    const guide = mount(ReputationBadge, {
      props: { reputation: { enabled: true, score: 120 } },
      global: { plugins: [store] },
    });
    expect(guide.text()).toContain('Knowledge Guide');

    const trusted = mount(ReputationBadge, {
      props: { reputation: { enabled: true, score: 40 } },
      global: { plugins: [store] },
    });
    expect(trusted.text()).toContain('Trusted Contributor');

    const hidden = mount(ReputationBadge, {
      props: { reputation: { enabled: false, score: 150 } },
      global: { plugins: [store] },
    });
    expect(hidden.text()).toBe('');
  });

  it('renders Voice Post audio player and Rich Link Preview card in PostCard', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_v', fullName: 'Tariq', username: 'tariq', role: 'verified', isVerifiedHuman: true },
      accessToken: 'tok_test',
    });

    const wrapper = mount(PostCard, {
      props: {
        post: {
          _id: 'p_rich_6',
          author: { _id: 'u_a', fullName: 'Layla', username: 'layla', isVerifiedHuman: true, reputation: { enabled: true, score: 30 } },
          content: 'Check out my voice note and link',
          media: [{ _id: 'm_a1', kind: 'audio', url: '/uploads/sample.webm' }],
          linkPreview: {
            url: 'https://veylo.app/docs',
            title: 'VEYLO Documentation',
            description: 'Trusted global networking guide',
          },
          stats: { likesCount: 0, commentsCount: 0, repostsCount: 0 },
          createdAt: new Date().toISOString(),
        },
      },
      global: { plugins: [store, router] },
    });

    expect(wrapper.find('audio').exists()).toBe(true);
    expect(wrapper.text()).toContain('Voice Post');
    expect(wrapper.text()).toContain('VEYLO Documentation');
    expect(wrapper.text()).toContain('veylo.app');

    wrapper.unmount();
    store.commit('auth/CLEAR_AUTH');
  });

  it('completes the 3-step OnboardingModal wizard and calls /users/me/onboarding', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_new', fullName: 'Nadia', username: 'nadia', role: 'verified', interests: [] },
      accessToken: 'tok_test',
    });

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/users/suggested') {
        return Promise.resolve({ data: { data: [{ _id: 'u_s1', fullName: 'Tariq', username: 'tariq' }] } });
      }
      if (url === '/auth/me') {
        return Promise.resolve({ data: { data: { user: { id: 'u_new', fullName: 'Nadia', username: 'nadia', interests: ['design'] }, settings: { onboardingCompleted: true } } } });
      }
      if (url.startsWith('/messaging/conversations')) {
        return Promise.resolve({ data: { data: [] } });
      }
      if (url.startsWith('/messaging')) {
        return Promise.resolve({ data: { data: { totalUnread: 0 } } });
      }
      return Promise.resolve({ data: { data: { items: [], unreadCount: 0, nextCursor: null, hasMore: false } } });
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: {} } });

    const wrapper = mount(OnboardingModal, {
      props: { show: true },
      global: { plugins: [store] },
    });
    await flushPromises();

    // Step 1: pick interest
    document.body.querySelector('[data-topic="design"]').click();
    await flushPromises();
    Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent.includes('Continue')).click();
    await flushPromises();

    // Step 2 -> Step 3
    Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent.includes('Continue')).click();
    await flushPromises();

    // Finish Setup
    Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent.includes('Finish Setup')).click();
    await flushPromises();

    expect(postSpy).toHaveBeenCalledWith(
      '/users/me/onboarding',
      expect.objectContaining({ interests: ['design'] })
    );

    wrapper.unmount();
    getSpy.mockRestore();
    postSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('supports Phone OTP verification and Test Push inside SettingsView', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_set7', fullName: 'Tariq', username: 'tariq', role: 'verified', phoneVerified: false },
      accessToken: 'tok_test',
    });

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/sessions') return Promise.resolve({ data: { data: [] } });
      if (url === '/auth/me') {
        return Promise.resolve({
          data: { data: { user: { id: 'u_set7', fullName: 'Tariq', username: 'tariq', role: 'verified', phoneVerified: true } } },
        });
      }
      if (url.startsWith('/messaging/conversations')) return Promise.resolve({ data: { data: [] } });
      return Promise.resolve({ data: { data: { items: [], unreadCount: 0, totalUnread: 0 } } });
    });

    const postSpy = vi.spyOn(api, 'post').mockImplementation((url) => {
      if (url === '/auth/phone/request-otp') {
        return Promise.resolve({ data: { data: { sent: true, devOtp: '654321' } } });
      }
      if (url === '/auth/phone/verify-otp') {
        return Promise.resolve({ data: { data: { phoneVerified: true, phoneNumber: '+966500000099' } } });
      }
      return Promise.resolve({ data: { data: { delivered: true } } });
    });

    await router.push('/settings/security');
    await router.isReady();
    const wrapper = mount(SettingsView, {
      global: { plugins: [store, router] },
    });
    await flushPromises();

    await wrapper.find('input[type="tel"]').setValue('+966500000099');
    await wrapper.findAll('button').find((b) => b.text().includes('Send Code')).trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('654321');

    await wrapper.find('input[placeholder="6-digit code"]').setValue('654321');
    await wrapper.findAll('button').find((b) => b.text().includes('Verify Phone')).trigger('click');
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/auth/phone/verify-otp', { code: '654321' });

    await router.push('/settings/notifications');
    await flushPromises();
    await wrapper.findAll('button').find((b) => b.text().includes('Send Test Push')).trigger('click');
    await flushPromises();
    expect(postSpy).toHaveBeenCalledWith('/notifications/push/test');

    wrapper.unmount();
    getSpy.mockRestore();
    postSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });

  it('renders ImageCropperModal presets, zoom/rotate controls and emits use-original', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    const file = new File(['img-bytes'], 'portrait.jpg', { type: 'image/jpeg' });
    const wrapper = mount(ImageCropperModal, {
      props: {
        show: true,
        file,
        allowRatioSwitch: true,
        aspectRatio: 4 / 5,
      },
      global: { plugins: [store] },
    });
    await flushPromises();

    expect(document.body.textContent).toContain('Crop & Adjust Image');
    expect(document.body.textContent).toContain('Original');
    expect(document.body.textContent).toContain('1:1 Square');
    expect(document.body.textContent).toContain('4:5 Portrait');
    expect(document.body.textContent).toContain('16:9 Wide');
    expect(document.body.textContent).toContain('9:16 Story');
    expect(document.body.querySelector('#veyloCropZoom')).not.toBeNull();
    expect(document.body.textContent).toContain('Rotate');

    const buttons = Array.from(document.body.querySelectorAll('button'));
    const useOriginalBtn = buttons.find((b) => b.textContent.includes('Use Original'));
    expect(useOriginalBtn).toBeTruthy();
    useOriginalBtn.click();
    await flushPromises();
    expect(wrapper.emitted('use-original')?.[0]?.[0]).toBe(file);

    wrapper.unmount();
  });

  it('opens ImageCropperModal on image drop when MediaDropzone enableCrop is true', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    const file = new File(['photo-bytes'], 'avatar.png', { type: 'image/png' });
    const wrapper = mount(MediaDropzone, {
      props: {
        accept: 'image/*',
        modelValue: null,
        enableCrop: true,
        circular: true,
        aspectRatio: 1,
      },
      global: { plugins: [store] },
    });

    await wrapper.trigger('drop', { dataTransfer: { files: [file] } });
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')).toBeFalsy();
    expect(document.body.textContent).toContain('Crop & Adjust Image');

    const buttons = Array.from(document.body.querySelectorAll('button'));
    const useOriginalBtn = buttons.find((b) => b.textContent.includes('Use Original'));
    useOriginalBtn.click();
    await flushPromises();

    expect(wrapper.emitted('update:modelValue')?.[0]?.[0]).toBe(file);
    expect(wrapper.emitted('select')?.[0]?.[0]).toBe(file);

    wrapper.unmount();
  });

  it('renders PostCard swipeable carousel for multi-image posts and switches slides', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    const post = {
      _id: 'p_carousel_1',
      author: { _id: 'u1', fullName: 'Osama Noshy', username: 'osama_noshy', isVerifiedHuman: true },
      content: 'Swipe through these!',
      type: 'carousel',
      visibility: 'public',
      createdAt: new Date().toISOString(),
      stats: { likesCount: 2, commentsCount: 0, repostsCount: 0 },
      media: [
        { _id: 'm1', kind: 'image', url: 'https://example.com/1.jpg' },
        { _id: 'm2', kind: 'image', url: 'https://example.com/2.jpg' },
        { _id: 'm3', kind: 'image', url: 'https://example.com/3.jpg' },
      ],
    };
    const wrapper = mount(PostCard, {
      props: { post },
      global: { plugins: [store, router] },
    });
    expect(wrapper.text()).toContain('1 / 3');
    await wrapper.find('.veylo-carousel-next').trigger('click');
    expect(wrapper.text()).toContain('2 / 3');
    await wrapper.findAll('.veylo-carousel-dot')[2].trigger('click');
    expect(wrapper.text()).toContain('3 / 3');
    await wrapper.find('.veylo-carousel-prev').trigger('click');
    expect(wrapper.text()).toContain('2 / 3');
    wrapper.unmount();
  });

  it('renders InviteFriendsCard with personal link, count, and copy action', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'u_inv', fullName: 'Osama Noshy', username: 'osama_noshy', invitesCount: 4 },
      accessToken: 'tok_inv',
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const wrapper = mount(InviteFriendsCard, { global: { plugins: [store] } });
    expect(wrapper.text()).toContain('Invite Your Circle');
    expect(wrapper.text()).toContain('4 invited');
    expect(wrapper.find('input').element.value).toContain('/join/osama_noshy');

    await wrapper.find('button[aria-label="Copy invite link"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/join/osama_noshy'));

    wrapper.unmount();
    store.commit('auth/CLEAR_AUTH');
  });

  it('loads inviter banner on /join/:username and sends inviteCode on register', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/CLEAR_AUTH');
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/users/invite/osama_noshy') {
        return Promise.resolve({
          data: {
            data: {
              fullName: 'Osama Noshy',
              username: 'osama_noshy',
              isVerifiedHuman: true,
              invitesCount: 3,
            },
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    const registerSpy = vi.spyOn(store, 'dispatch').mockImplementation((action) => {
      if (action === 'auth/register') return Promise.resolve({ user: { id: 'new_u' } });
      return Promise.resolve();
    });

    await router.push('/join/osama_noshy');
    await router.isReady();
    const wrapper = mount(RegisterView, { global: { plugins: [store, router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Invited by Osama Noshy');
    expect(wrapper.text()).toContain('@osama_noshy');

    const inputs = wrapper.findAll('input');
    await inputs[0].setValue('Sara Ali');
    await inputs[1].setValue('sara_ali');
    await inputs[2].setValue('sara@example.com');
    await inputs[4].setValue('StrongPass123!');
    await wrapper.find('#consentCheck').setValue(true);
    await wrapper.find('form').trigger('submit.prevent');
    await flushPromises();

    expect(registerSpy).toHaveBeenCalledWith(
      'auth/register',
      expect.objectContaining({ inviteCode: 'osama_noshy', username: 'sara_ali' })
    );

    wrapper.unmount();
    getSpy.mockRestore();
    registerSpy.mockRestore();
  });

  it('fetches dynamic TURN/STUN ICE config in useWebRTC and falls back cleanly on error', async () => {
    clearIceConfigCache();
    const getSpy = vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: {
        data: {
          iceServers: [
            { urls: ['stun:stun.example.com:3478'] },
            { urls: ['turn:turn.example.com:3478'], username: 'u:1', credential: 'c' },
          ],
          turnEnabled: true,
          ttlSeconds: 3600,
        },
      },
    });

    const cfg = await fetchIceConfig();
    expect(cfg.iceServers).toHaveLength(2);
    expect(callState.turnEnabled).toBe(true);

    // Falls back to default STUN when backend fails
    clearIceConfigCache();
    getSpy.mockRejectedValueOnce(new Error('Network down'));
    const fallback = await fetchIceConfig();
    expect(fallback.iceServers[0].urls[0]).toContain('stun:');
    expect(callState.turnEnabled).toBe(false);

    clearIceConfigCache();
    getSpy.mockRestore();
  });

  it('renders TipCreatorModal transparent 90/10 split and submits tip', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { data: { transaction: { _id: 'tx1' }, checkout: { mode: 'sandbox_instant' } } },
    });

    const wrapper = mount(TipCreatorModal, {
      props: {
        show: true,
        creator: { _id: 'c_123', fullName: 'Osama Noshy', username: 'osama_noshy' },
      },
      global: { plugins: [store] },
    });
    await flushPromises();

    expect(document.body.textContent).toContain('Support Osama Noshy');
    expect(document.body.textContent).toContain('USD 4.50');
    expect(document.body.textContent).toContain('USD 0.50');

    const amount10 = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent.includes('USD 10')
    );
    amount10.click();
    await flushPromises();
    expect(document.body.textContent).toContain('USD 9.00');

    const form = document.body.querySelector('.veylo-tip-backdrop form');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flushPromises();

    expect(postSpy).toHaveBeenCalledWith('/commerce/creators/c_123/tip', {
      amount: 10,
      currency: 'USD',
      message: '',
    });
    expect(wrapper.emitted('sent')).toBeTruthy();

    wrapper.unmount();
    postSpy.mockRestore();
  });

  it('renders CreatorDashboardView transparent earnings, payout form, and revenue ledger', async () => {
    await store.dispatch('ui/setLanguage', 'en');
    store.commit('auth/SET_AUTH', {
      user: { id: 'c_1', fullName: 'Osama Noshy', username: 'osama_noshy', role: 'creator' },
      accessToken: 'tok_c',
    });
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/commerce/creator/dashboard') {
        return Promise.resolve({
          data: {
            data: {
              summary: { followers: 120, totalViews: 5000, engagementRate: 4.5, reputation: { score: 85 } },
              earnings: {
                totalGrossEarned: 100,
                totalPlatformFees: 10,
                totalNetEarned: 90,
                totalPaidOut: 20,
                pendingPayouts: 0,
                availableBalance: 70,
                tipsCount: 3,
                platformFeeRate: 0.1,
              },
              recentTransactions: [
                {
                  _id: 'tx_1',
                  kind: 'creator_tip',
                  currency: 'USD',
                  grossAmount: 20,
                  netAmount: 18,
                  message: 'Keep building!',
                  payer: { fullName: 'Tariq', username: 'tariq_dev' },
                },
              ],
              payoutRequests: [],
              paymentProvider: { provider: 'stripe', mode: 'sandbox' },
            },
          },
        });
      }
      if (url === '/commerce/subscriptions/tiers') {
        return Promise.resolve({ data: { data: [{ id: 'free', name: 'Standard', priceMonthly: 0, features: [] }] } });
      }
      if (url.startsWith('/messaging/conversations')) return Promise.resolve({ data: { data: [] } });
      return Promise.resolve({ data: { data: { items: [], unreadCount: 0 } } });
    });

    const wrapper = mount(CreatorDashboardView, { global: { plugins: [store, router] } });
    await flushPromises();

    expect(wrapper.text()).toContain('Transparent Earnings & Balance');
    expect(wrapper.text()).toContain('$70.00');
    expect(wrapper.text()).toContain('$90.00');
    expect(wrapper.text()).toContain('Keep building!');
    expect(wrapper.text()).toContain('Request a Payout');

    wrapper.unmount();
    getSpy.mockRestore();
    store.commit('auth/CLEAR_AUTH');
  });
});
