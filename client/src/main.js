import { createApp } from 'vue';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import './styles/main.scss';

import App from './App.vue';
import router from './router';
import store from './store';
import { bindSocketStore } from './services/socket';

bindSocketStore(store);

createApp(App).use(store).use(router).mount('#app');
