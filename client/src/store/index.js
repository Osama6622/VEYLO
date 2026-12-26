import { createStore } from 'vuex';
import auth from './modules/auth';
import ui from './modules/ui';
import feed from './modules/feed';
import notifications from './modules/notifications';
import messaging from './modules/messaging';

export default createStore({
  modules: {
    auth,
    ui,
    feed,
    notifications,
    messaging,
  },
});
