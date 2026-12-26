import { createStore } from 'vuex';
import auth from './modules/auth';
import ui from './modules/ui';
import feed from './modules/feed';
import notifications from './modules/notifications';

export default createStore({
  modules: {
    auth,
    ui,
    feed,
    notifications,
  },
});
