import { useStore } from 'vuex';
import { useI18n } from '@/composables/useI18n';

export function useShare() {
  const store = useStore();
  const { t } = useI18n();

  async function copyToClipboard(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (typeof document !== 'undefined') {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand?.('copy');
        return true;
      } finally {
        document.body.removeChild(ta);
      }
    }
    return false;
  }

  async function shareItem({ title = 'VEYLO', text = '', url = '' } = {}) {
    const shareUrl = url || (typeof window !== 'undefined' ? window.location.href : '');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url: shareUrl });
        return { method: 'native', ok: true };
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { method: 'native', ok: false, cancelled: true };
        }
      }
    }

    try {
      await copyToClipboard(shareUrl);
      store.dispatch('ui/notify', { message: t('share.linkCopied'), variant: 'success' });
      return { method: 'clipboard', ok: true };
    } catch {
      store.dispatch('ui/notify', { message: t('share.shareFailed'), variant: 'warning' });
      return { method: 'clipboard', ok: false };
    }
  }

  return { shareItem, copyToClipboard };
}
