import { ref, onMounted, onUnmounted } from 'vue';
import api from '@/services/api';

const wellbeingNudge = ref(null);
let heartbeatInterval = null;

export function useWellbeingTracker(isAuthGetter) {
  async function sendHeartbeat() {
    if (import.meta.env.MODE === 'test') return;
    if (!isAuthGetter?.value) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    try {
      const { data } = await api.post('/wellbeing/heartbeat', { minutes: 1 });
      const info = data?.data;
      if (!info) return;
      if (info.limitReached) {
        wellbeingNudge.value = { type: 'limit', minutes: info.dailyUsageMinutes };
      } else if (info.breakDue) {
        wellbeingNudge.value = { type: 'break', minutes: info.dailyUsageMinutes };
      }
    } catch {
      // ignore offline heartbeat errors
    }
  }

  function dismissNudge() {
    wellbeingNudge.value = null;
  }

  onMounted(() => {
    if (import.meta.env.MODE === 'test') return;
    if (heartbeatInterval) return;
    heartbeatInterval = setInterval(sendHeartbeat, 60000);
  });

  onUnmounted(() => {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
  });

  return { wellbeingNudge, dismissNudge };
}
