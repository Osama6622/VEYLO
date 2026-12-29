import { io } from 'socket.io-client';
import { bindCallSocketListeners } from '@/composables/useWebRTC';

let socket = null;
let boundStore = null;

export function bindSocketStore(store) {
  boundStore = store;
}

export function connectSocket(token, store = null) {
  if (store) boundStore = store;
  if (!token) return null;
  if (socket && socket.connected) return socket;

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  socket = io('/', {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  socket.on('notification:new', (notif) => {
    if (boundStore) {
      boundStore.commit('notifications/PREPEND_NOTIFICATION', notif);
    }
  });

  socket.on('message:new', (msg) => {
    if (boundStore) {
      boundStore.dispatch('messaging/handleIncomingMessage', msg);
    }
  });

  socket.on('presence:update', (payload) => {
    if (boundStore) {
      boundStore.dispatch('messaging/updatePresence', payload);
    }
  });

  socket.on('post:new', (payload) => {
    if (!boundStore || !payload?.post) return;
    const myId = String(boundStore.state.auth?.user?.id || '');
    if (myId && String(payload.authorId) === myId) return;
    boundStore.commit('feed/QUEUE_NEW_POST', payload.post);
  });

  bindCallSocketListeners(socket);

  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
