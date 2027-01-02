import { createRouter, createWebHistory } from 'vue-router';
import store from '@/store';

const routes = [
  // PUBLIC (1–11)
  { path: '/', name: 'landing', component: () => import('@/views/public/LandingView.vue') },
  { path: '/about', name: 'about', meta: { docKey: 'about' }, component: () => import('@/views/public/StaticInfoView.vue') },
  { path: '/features', name: 'features', meta: { docKey: 'features' }, component: () => import('@/views/public/StaticInfoView.vue') },
  { path: '/guidelines', name: 'guidelines', meta: { docKey: 'guidelines' }, component: () => import('@/views/public/StaticInfoView.vue') },
  { path: '/privacy', name: 'privacy', meta: { docKey: 'privacy' }, component: () => import('@/views/public/StaticInfoView.vue') },
  { path: '/terms', name: 'terms', meta: { docKey: 'terms' }, component: () => import('@/views/public/StaticInfoView.vue') },
  { path: '/login', name: 'login', component: () => import('@/views/auth/LoginView.vue') },
  { path: '/register', name: 'register', component: () => import('@/views/auth/RegisterView.vue') },
  { path: '/join/:username', name: 'join-invite', component: () => import('@/views/auth/RegisterView.vue') },
  { path: '/verify-identity', name: 'verify-identity', meta: { requiresAuth: true }, component: () => import('@/views/auth/IdentityVerificationView.vue') },
  { path: '/forgot-password', name: 'forgot-password', component: () => import('@/views/auth/ForgotPasswordView.vue') },
  { path: '/reset-password', name: 'reset-password', component: () => import('@/views/auth/ResetPasswordView.vue') },

  // SOCIAL (12–34)
  { path: '/feed', name: 'feed', meta: { requiresAuth: true }, component: () => import('@/views/social/HomeFeedView.vue') },
  { path: '/posts/:postId', name: 'post-detail', component: () => import('@/views/social/PostDetailView.vue') },
  { path: '/explore', name: 'explore', component: () => import('@/views/social/ExploreView.vue') },
  { path: '/search', name: 'search', component: () => import('@/views/social/SearchView.vue') },
  { path: '/profile/edit', name: 'edit-profile', meta: { requiresAuth: true }, component: () => import('@/views/social/EditProfileView.vue') },
  { path: '/profile/:username', name: 'profile', component: () => import('@/views/social/ProfileView.vue') },
  { path: '/profile/:username/followers', name: 'followers', meta: { listMode: 'followers' }, component: () => import('@/views/social/ProfileView.vue') },
  { path: '/profile/:username/following', name: 'following', meta: { listMode: 'following' }, component: () => import('@/views/social/ProfileView.vue') },
  { path: '/friends', name: 'friends', meta: { requiresAuth: true, listMode: 'friends' }, component: () => import('@/views/social/ProfileView.vue') },
  { path: '/stories', name: 'stories', meta: { requiresAuth: true }, component: () => import('@/views/social/StoriesView.vue') },
  { path: '/reels', name: 'reels', component: () => import('@/views/social/ReelsView.vue') },
  { path: '/messages', name: 'messages', meta: { requiresAuth: true }, component: () => import('@/views/social/MessagingView.vue') },
  { path: '/notifications', name: 'notifications', meta: { requiresAuth: true }, component: () => import('@/views/social/NotificationsView.vue') },
  { path: '/bookmarks', name: 'bookmarks', meta: { requiresAuth: true }, component: () => import('@/views/social/BookmarksView.vue') },
  { path: '/collections', name: 'collections', meta: { requiresAuth: true }, component: () => import('@/views/social/BookmarksView.vue') },
  { path: '/circles', name: 'circles', meta: { requiresAuth: true }, component: () => import('@/views/communities/CirclesView.vue') },
  { path: '/groups', name: 'groups', component: () => import('@/views/communities/GroupsView.vue') },
  { path: '/groups/:slug', name: 'group-detail', component: () => import('@/views/communities/GroupDetailView.vue') },
  { path: '/knowledge', name: 'knowledge', component: () => import('@/views/communities/KnowledgeRoomsView.vue') },
  { path: '/events', name: 'events', component: () => import('@/views/communities/EventsMemoriesView.vue') },
  { path: '/businesses', name: 'businesses', component: () => import('@/views/commerce/BusinessPagesView.vue') },
  { path: '/marketplace', name: 'marketplace', component: () => import('@/views/commerce/MarketplaceView.vue') },
  { path: '/creator', name: 'creator', meta: { requiresAuth: true }, component: () => import('@/views/commerce/CreatorDashboardView.vue') },
  { path: '/wellbeing', name: 'wellbeing', meta: { requiresAuth: true }, component: () => import('@/views/wellbeing/WellbeingView.vue') },

  // SETTINGS (35–42)
  { path: '/settings', redirect: '/settings/account' },
  { path: '/settings/:section', name: 'settings', meta: { requiresAuth: true }, component: () => import('@/views/settings/SettingsView.vue') },

  // ADMIN (43–55)
  { path: '/admin', name: 'admin', meta: { requiresAuth: true, requiresAdmin: true }, component: () => import('@/views/admin/AdminDashboardView.vue') },
  { path: '/admin/:section', name: 'admin-section', meta: { requiresAuth: true, requiresAdmin: true }, component: () => import('@/views/admin/AdminDashboardView.vue') },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach(async (to, _from, next) => {
  if (!store.state.auth.initialized) {
    await store.dispatch('auth/fetchMe');
  }
  const isAuth = store.getters['auth/isAuthenticated'];
  const isAdmin = store.getters['auth/isAdminOrMod'];

  if (to.meta.requiresAuth && !isAuth) {
    return next({ name: 'login', query: { redirect: to.fullPath } });
  }
  if (to.meta.requiresAdmin && !isAdmin) {
    return next({ name: 'feed' });
  }
  next();
});

export default router;
