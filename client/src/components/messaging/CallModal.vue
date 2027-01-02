<template>
  <Teleport to="body">
    <!-- Incoming Call Ring Card -->
    <div
      v-if="callState.status === 'ringing'"
      class="position-fixed top-0 end-0 m-3 p-3 veylo-card shadow-lg"
      style="width: 320px; z-index: 1100; border-color: var(--veylo-primary) !important"
      role="dialog"
      aria-modal="true"
    >
      <div class="d-flex align-items-center gap-3 mb-3">
        <img
          :src="peerAvatar"
          class="veylo-avatar veylo-avatar-verified"
          style="width: 48px; height: 48px"
        />
        <div>
          <div class="fw-bold">{{ callState.peerUser?.fullName || 'VEYLO User' }}</div>
          <div class="small text-primary">
            <i :class="callState.callType === 'video' ? 'bi bi-camera-video-fill me-1' : 'bi bi-telephone-fill me-1'"></i>
            {{ callState.callType === 'video' ? t('messaging.call.incomingVideo') : t('messaging.call.incomingVoice') }}
          </div>
        </div>
      </div>
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-sm btn-success rounded-pill flex-grow-1" @click="onAccept">
          <i class="bi bi-telephone-fill me-1"></i> {{ t('messaging.call.accept') }}
        </button>
        <button type="button" class="btn btn-sm btn-danger rounded-pill flex-grow-1" @click="rejectIncomingCall">
          <i class="bi bi-telephone-x-fill me-1"></i> {{ t('messaging.call.decline') }}
        </button>
      </div>
    </div>

    <!-- Active Calling / Connected Modal -->
    <div
      v-else-if="callState.status === 'calling' || callState.status === 'connected'"
      class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(11, 14, 20, 0.85); backdrop-filter: blur(8px); z-index: 1100"
      role="dialog"
      aria-modal="true"
    >
      <div class="veylo-card p-4 text-center position-relative overflow-hidden" style="max-width: 680px; width: 100%">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div class="fw-bold">{{ callState.peerUser?.fullName || 'VEYLO Call' }}</div>
          <span class="badge rounded-pill" :class="callState.status === 'connected' ? 'bg-success' : 'bg-primary'">
            {{ callState.status === 'connected' ? `${t('messaging.call.connected')} · ${formattedDuration}` : t('messaging.call.calling') }}
          </span>
        </div>

        <!-- Video Layout -->
        <div v-if="callState.callType === 'video'" class="position-relative rounded-3 overflow-hidden bg-black mb-3" style="height: 360px">
          <video ref="remoteVideoRef" autoplay playsinline class="w-100 h-100 object-fit-cover"></video>
          <video
            ref="localVideoRef"
            autoplay
            muted
            playsinline
            class="position-absolute bottom-0 end-0 m-2 rounded-3 border border-light bg-dark"
            style="width: 140px; height: 100px; object-fit: cover"
          ></video>
        </div>

        <!-- Voice Layout -->
        <div v-else class="py-5">
          <audio ref="remoteAudioRef" autoplay></audio>
          <div class="mx-auto mb-3 p-2 rounded-circle d-inline-block" style="background: var(--veylo-gradient)">
            <img :src="peerAvatar" class="rounded-circle" style="width: 96px; height: 96px; object-fit: cover; background: var(--veylo-surface-2)" :alt="callState.peerUser?.fullName || ''" />
          </div>
          <div class="fs-5 fw-bold">{{ callState.peerUser?.fullName }}</div>
          <div class="small veylo-text-muted mt-1">{{ formattedDuration }}</div>
        </div>

        <div v-if="callState.error" class="alert alert-warning py-2 small">{{ callState.error }}</div>

        <!-- Controls -->
        <div class="d-flex justify-content-center gap-3 mt-2">
          <button
            type="button"
            class="btn rounded-pill px-3"
            :class="callState.isMuted ? 'btn-warning' : 'veylo-btn-ghost'"
            @click="toggleMute"
          >
            <i :class="callState.isMuted ? 'bi bi-mic-mute-fill me-1' : 'bi bi-mic-fill me-1'"></i>
            {{ callState.isMuted ? t('messaging.call.unmute') : t('messaging.call.mute') }}
          </button>

          <button
            v-if="callState.callType === 'video'"
            type="button"
            class="btn rounded-pill px-3"
            :class="callState.isCameraOff ? 'btn-warning' : 'veylo-btn-ghost'"
            @click="toggleCamera"
          >
            <i :class="callState.isCameraOff ? 'bi bi-camera-video-off-fill me-1' : 'bi bi-camera-video-fill me-1'"></i>
            {{ callState.isCameraOff ? t('messaging.call.cameraOn') : t('messaging.call.cameraOff') }}
          </button>

          <button type="button" class="btn btn-danger rounded-pill px-4 fw-semibold" @click="endCall(true)">
            <i class="bi bi-telephone-x-fill me-1"></i> {{ t('messaging.call.endCall') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watchEffect } from 'vue';
import { useStore } from 'vuex';
import { useWebRTC } from '@/composables/useWebRTC';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();
const {
  callState,
  localStreamRef,
  remoteStreamRef,
  acceptIncomingCall,
  rejectIncomingCall,
  endCall,
  toggleMute,
  toggleCamera,
} = useWebRTC();

const localVideoRef = ref(null);
const remoteVideoRef = ref(null);
const remoteAudioRef = ref(null);

const peerAvatar = computed(() => {
  const u = callState.peerUser;
  return u?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u?.username || 'veylo'}`;
});

const formattedDuration = computed(() => {
  const m = String(Math.floor(callState.durationSeconds / 60)).padStart(2, '0');
  const s = String(callState.durationSeconds % 60).padStart(2, '0');
  return `${m}:${s}`;
});

watchEffect(() => {
  if (localVideoRef.value && localStreamRef.value) {
    localVideoRef.value.srcObject = localStreamRef.value;
  }
  if (remoteVideoRef.value && remoteStreamRef.value) {
    remoteVideoRef.value.srcObject = remoteStreamRef.value;
  }
  if (remoteAudioRef.value && remoteStreamRef.value) {
    remoteAudioRef.value.srcObject = remoteStreamRef.value;
  }
});

async function onAccept() {
  try {
    await acceptIncomingCall();
  } catch {
    store.dispatch('ui/notify', {
      message: t('messaging.call.mediaPermissionError'),
      variant: 'danger',
    });
  }
}
</script>
