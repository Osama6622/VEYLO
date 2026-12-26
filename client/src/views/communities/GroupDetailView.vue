<template>
  <AppShell>
    <div v-if="group" class="veylo-card p-4 mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
        <div>
          <span class="badge bg-primary-subtle text-primary rounded-pill mb-2">{{ group.category }} · {{ group.privacy === 'private' ? t('common.private') : t('common.public') }}</span>
          <h3 class="fw-bold mb-1">{{ group.name }}</h3>
          <p class="veylo-text-muted mb-2">{{ group.description }}</p>
          <div class="small veylo-text-muted">{{ t('common.members', { count: group.membersCount }) }}</div>
        </div>
        <button class="btn veylo-btn-primary" @click="toggleJoin">
          {{ membership ? t('groups.leaveGroup') : t('groups.joinGroup') }}
        </button>
      </div>
      <div v-if="group.pinnedAnnouncement" class="alert alert-info mt-3 mb-0 py-2 small">
        <i class="bi bi-pin-angle-fill me-1"></i> <strong>{{ t('groups.pinned') }}</strong> {{ group.pinnedAnnouncement }}
      </div>
    </div>

    <PostComposer v-if="group && canViewContent" :group-id="group._id" @created="load" />
    <PostCard v-for="p in posts" :key="p._id" :post="p" />
  </AppShell>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import PostComposer from '@/components/posts/PostComposer.vue';
import PostCard from '@/components/posts/PostCard.vue';
import { useI18n } from '@/composables/useI18n';

const route = useRoute();
const { t } = useI18n();
const group = ref(null);
const membership = ref(null);
const canViewContent = ref(false);
const posts = ref([]);

async function load() {
  const { data } = await api.get(`/groups/${route.params.slug}`);
  group.value = data.data.group;
  membership.value = data.data.membership;
  canViewContent.value = data.data.canViewContent;
  posts.value = data.data.posts || [];
}

async function toggleJoin() {
  await api.post(`/groups/${group.value._id}/join`);
  await load();
}

onMounted(load);
</script>
