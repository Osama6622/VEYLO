import { reactive, shallowRef } from 'vue';
import api from '@/services/api';
import { getSocket } from '@/services/socket';

const DEFAULT_ICE_CONFIG = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ],
};

let cachedIceConfig = null;
let cachedIceExpiresAt = 0;

export function clearIceConfigCache() {
  cachedIceConfig = null;
  cachedIceExpiresAt = 0;
}

export async function fetchIceConfig() {
  const now = Date.now();
  if (cachedIceConfig && now < cachedIceExpiresAt) {
    return cachedIceConfig;
  }
  try {
    const { data } = await api.get('/messaging/ice-servers');
    const payload = data?.data;
    if (Array.isArray(payload?.iceServers) && payload.iceServers.length > 0) {
      const ttlSeconds = Number(payload.ttlSeconds || 3600);
      cachedIceConfig = {
        iceServers: payload.iceServers,
      };
      cachedIceExpiresAt = now + Math.max(60, ttlSeconds - 300) * 1000;
      callState.turnEnabled = Boolean(payload.turnEnabled);
      return cachedIceConfig;
    }
  } catch {
    // Graceful fallback to public STUN if ICE endpoint is unreachable
  }
  callState.turnEnabled = false;
  return DEFAULT_ICE_CONFIG;
}

export const callState = reactive({
  status: 'idle', // 'idle' | 'calling' | 'ringing' | 'connected'
  callType: 'voice', // 'voice' | 'video'
  peerUser: null,
  peerUserId: '',
  conversationId: null,
  incomingOffer: null,
  isMuted: false,
  isCameraOff: false,
  durationSeconds: 0,
  turnEnabled: false,
  error: '',
});

export const localStreamRef = shallowRef(null);
export const remoteStreamRef = shallowRef(null);

let peerConnection = null;
let pendingCandidates = [];
let durationTimer = null;

function startTimer() {
  stopTimer();
  callState.durationSeconds = 0;
  durationTimer = setInterval(() => {
    callState.durationSeconds += 1;
  }, 1000);
}

function stopTimer() {
  if (durationTimer) {
    clearInterval(durationTimer);
    durationTimer = null;
  }
}

function stopStreams() {
  if (localStreamRef.value) {
    localStreamRef.value.getTracks().forEach((t) => t.stop());
    localStreamRef.value = null;
  }
  if (remoteStreamRef.value) {
    remoteStreamRef.value.getTracks().forEach((t) => t.stop());
    remoteStreamRef.value = null;
  }
}

function resetCallState() {
  stopTimer();
  stopStreams();
  if (peerConnection) {
    peerConnection.onicecandidate = null;
    peerConnection.ontrack = null;
    peerConnection.close();
    peerConnection = null;
  }
  pendingCandidates = [];
  callState.status = 'idle';
  callState.callType = 'voice';
  callState.peerUser = null;
  callState.peerUserId = '';
  callState.conversationId = null;
  callState.incomingOffer = null;
  callState.isMuted = false;
  callState.isCameraOff = false;
  callState.durationSeconds = 0;
  callState.error = '';
}

function createPeerConnection(socket, targetUserId, iceConfig = DEFAULT_ICE_CONFIG) {
  let iceRestartAttempted = false;
  const pc = new RTCPeerConnection(iceConfig);
  pc.onicecandidate = (event) => {
    if (event.candidate && socket) {
      socket.emit('call:ice-candidate', {
        toUserId: targetUserId,
        candidate: event.candidate,
      });
    }
  };
  pc.ontrack = (event) => {
    if (event.streams?.[0]) {
      remoteStreamRef.value = event.streams[0];
    }
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') {
      iceRestartAttempted = false;
    } else if (pc.connectionState === 'disconnected' && !iceRestartAttempted) {
      iceRestartAttempted = true;
      if (typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
    } else if (['failed', 'closed'].includes(pc.connectionState)) {
      resetCallState();
    }
  };
  return pc;
}

async function flushPendingCandidates() {
  if (!peerConnection || !peerConnection.remoteDescription) return;
  const list = [...pendingCandidates];
  pendingCandidates = [];
  for (const candidate of list) {
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore stale candidate errors
    }
  }
}

export function bindCallSocketListeners(socket) {
  if (!socket || socket._veyloCallBound) return;
  socket._veyloCallBound = true;

  socket.on('call:offer', ({ fromUserId, fromUser, conversationId, offer, callType }) => {
    if (callState.status !== 'idle') {
      socket.emit('call:reject', { toUserId: fromUserId, conversationId, reason: 'busy' });
      return;
    }
    callState.status = 'ringing';
    callState.callType = callType || 'voice';
    callState.peerUserId = String(fromUserId);
    callState.peerUser = fromUser || { _id: fromUserId, fullName: 'VEYLO User' };
    callState.conversationId = conversationId || null;
    callState.incomingOffer = offer;
    callState.error = '';
  });

  socket.on('call:answer', async ({ answer }) => {
    if (!peerConnection || !answer) return;
    try {
      await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
      await flushPendingCandidates();
      callState.status = 'connected';
      startTimer();
    } catch (err) {
      callState.error = err.message || 'Failed to establish call';
    }
  });

  socket.on('call:ice-candidate', async ({ candidate }) => {
    if (!candidate) return;
    if (!peerConnection || !peerConnection.remoteDescription) {
      pendingCandidates.push(candidate);
      return;
    }
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Ignore candidate error
    }
  });

  socket.on('call:reject', () => {
    resetCallState();
  });

  socket.on('call:end', () => {
    resetCallState();
  });
}

export function useWebRTC() {
  async function acquireMedia(callType) {
    if (!navigator?.mediaDevices?.getUserMedia) {
      throw new Error('Microphone / camera access is not supported in this browser');
    }
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: callType === 'video',
    });
  }

  async function startCall({ peerUser, conversationId = null, callType = 'voice' }) {
    const socket = getSocket();
    if (!socket || !peerUser?._id) {
      callState.error = 'Realtime connection unavailable';
      return;
    }
    const targetUserId = String(peerUser._id);
    callState.status = 'calling';
    callState.callType = callType;
    callState.peerUser = peerUser;
    callState.peerUserId = targetUserId;
    callState.conversationId = conversationId;
    callState.error = '';

    try {
      const [stream, iceConfig] = await Promise.all([
        acquireMedia(callType),
        fetchIceConfig(),
      ]);
      localStreamRef.value = stream;
      peerConnection = createPeerConnection(socket, targetUserId, iceConfig);
      stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      socket.emit('call:offer', {
        toUserId: targetUserId,
        conversationId,
        offer,
        callType,
      });
    } catch (err) {
      resetCallState();
      callState.error = err.message || 'Microphone/camera permission denied';
      throw err;
    }
  }

  async function acceptIncomingCall() {
    const socket = getSocket();
    if (!socket || !callState.incomingOffer || !callState.peerUserId) return;

    try {
      const [stream, iceConfig] = await Promise.all([
        acquireMedia(callState.callType),
        fetchIceConfig(),
      ]);
      localStreamRef.value = stream;
      peerConnection = createPeerConnection(socket, callState.peerUserId, iceConfig);
      stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));

      await peerConnection.setRemoteDescription(new RTCSessionDescription(callState.incomingOffer));
      await flushPendingCandidates();

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      socket.emit('call:answer', {
        toUserId: callState.peerUserId,
        conversationId: callState.conversationId,
        answer,
      });

      callState.incomingOffer = null;
      callState.status = 'connected';
      startTimer();
    } catch (err) {
      rejectIncomingCall();
      callState.error = err.message || 'Microphone/camera permission denied';
      throw err;
    }
  }

  function rejectIncomingCall() {
    const socket = getSocket();
    if (socket && callState.peerUserId) {
      socket.emit('call:reject', {
        toUserId: callState.peerUserId,
        conversationId: callState.conversationId,
        reason: 'declined',
      });
    }
    resetCallState();
  }

  function endCall(notifyPeer = true) {
    const socket = getSocket();
    if (notifyPeer && socket && callState.peerUserId) {
      socket.emit('call:end', {
        toUserId: callState.peerUserId,
        conversationId: callState.conversationId,
      });
    }
    resetCallState();
  }

  function toggleMute() {
    if (!localStreamRef.value) return;
    callState.isMuted = !callState.isMuted;
    localStreamRef.value.getAudioTracks().forEach((t) => {
      t.enabled = !callState.isMuted;
    });
  }

  function toggleCamera() {
    if (!localStreamRef.value) return;
    callState.isCameraOff = !callState.isCameraOff;
    localStreamRef.value.getVideoTracks().forEach((t) => {
      t.enabled = !callState.isCameraOff;
    });
  }

  return {
    callState,
    localStreamRef,
    remoteStreamRef,
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    endCall,
    toggleMute,
    toggleCamera,
    fetchIceConfig,
  };
}
