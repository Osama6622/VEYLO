<template>
  <article v-if="!isDeletedLocal" class="veylo-card p-3 mb-3">
    <!-- Header -->
    <div class="d-flex justify-content-between align-items-start mb-2">
      <div class="d-flex align-items-center gap-2">
        <router-link :to="`/profile/${post.author?.username}`">
          <img
            :src="post.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${post.author?.username}`"
            class="veylo-avatar"
            :class="{ 'veylo-avatar-verified': post.author?.isVerifiedHuman }"
            :alt="post.author?.fullName"
          />
        </router-link>
        <div>
          <div class="d-flex align-items-center flex-wrap gap-1">
            <router-link
              :to="`/profile/${post.author?.username}`"
              class="fw-bold text-decoration-none"
              style="color: var(--veylo-text)"
            >
              {{ post.author?.fullName }}
            </router-link>
            <HumanIdBadge :verified="post.author?.isVerifiedHuman" compact />
            <span v-if="post.circle" class="badge rounded-pill" :style="{ background: post.circle.color || '#7C3AED' }">
              ⭕ {{ post.circle.name }}
            </span>
            <span v-if="post.isSponsored" class="badge bg-secondary-subtle text-secondary rounded-pill">
              {{ post.sponsorLabel || t('common.sponsored') }}
            </span>
          </div>
          <div class="small veylo-text-muted">
            @{{ post.author?.username }} ·
            <router-link :to="`/posts/${post._id}`" class="veylo-text-muted text-decoration-none">
              {{ formatTime(post.createdAt) }}
            </router-link>
            <span v-if="post.isEdited">· {{ t('common.edited') }}</span>
          </div>
        </div>
      </div>

      <div class="d-flex align-items-center gap-1">
        <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="toggleWhy" :title="t('feed.whyRecommended')">
          <i class="bi bi-info-circle"></i>
        </button>
        <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="translatePost" :title="t('feed.translate')">
          <i class="bi bi-translate"></i>
        </button>
        <button v-if="isMine" class="btn btn-sm veylo-btn-ghost py-0 px-2 text-danger" @click="showDeleteConfirm = true" :title="t('common.delete')">
          <i class="bi bi-trash"></i>
        </button>
      </div>
    </div>

    <!-- Why Recommended Banner (My Feed, My Rules) -->
    <div v-if="whyReasons.length" class="alert alert-info py-2 px-3 small mb-2">
      <div class="fw-semibold mb-1"><i class="bi bi-sliders me-1"></i> {{ t('post.whySeeingTitle') }}</div>
      <ul class="mb-0 ps-3">
        <li v-for="(r, i) in whyReasons" :key="i">{{ r }}</li>
      </ul>
    </div>

    <!-- Article Title -->
    <h5 v-if="post.articleTitle" class="fw-bold mb-2">{{ post.articleTitle }}</h5>

    <!-- Body Content -->
    <p class="mb-2" style="white-space: pre-wrap; line-height: 1.55">{{ displayedText }}</p>

    <!-- Universal Language indicator (never overwrites original) -->
    <div v-if="translatedText" class="small veylo-text-muted mb-2 d-flex align-items-center gap-2">
      <span><i class="bi bi-translate text-primary"></i> {{ t('post.universalTranslation') }}</span>
      <button class="btn btn-link btn-sm p-0" @click="showTranslated = !showTranslated">
        {{ showTranslated ? t('feed.showOriginal') : t('post.showTranslation') }}
      </button>
    </div>

    <!-- Media Gallery -->
    <div v-if="post.media && post.media.length" class="mb-2">
      <div class="row g-2">
        <div v-for="m in post.media" :key="m._id" :class="post.media.length === 1 ? 'col-12' : 'col-6'">
          <img
            v-if="m.kind === 'image'"
            :src="m.url"
            class="img-fluid rounded-3 w-100"
            style="max-height: 420px; object-fit: cover"
            loading="lazy"
            :alt="t('post.attachmentAlt')"
          />
          <video v-else-if="m.kind === 'video'" :src="m.url" controls class="w-100 rounded-3" style="max-height: 420px"></video>
        </div>
      </div>
    </div>

    <!-- Poll -->
    <div v-if="post.poll && post.poll.options?.length" class="p-3 rounded-3 mb-2" style="background: var(--veylo-surface-2)">
      <div class="fw-semibold mb-2">{{ post.poll.question }}</div>
      <div class="d-flex flex-column gap-2">
        <button
          v-for="opt in post.poll.options"
          :key="opt.id"
          type="button"
          class="btn btn-sm text-start d-flex justify-content-between align-items-center border"
          style="background: var(--veylo-surface); color: var(--veylo-text)"
          @click="votePoll(opt.id)"
        >
          <span>{{ opt.text }}</span>
          <span class="badge bg-primary-subtle text-primary">{{ t('common.votes', { count: opt.votesCount }) }}</span>
        </button>
      </div>
    </div>

    <!-- Context Before Sharing Notes -->
    <div v-if="post.contextNotes && post.contextNotes.length" class="veylo-context-box mb-2">
      <div class="fw-semibold mb-1"><i class="bi bi-journal-check text-warning me-1"></i> {{ t('post.contextTitle') }}</div>
      <div v-for="note in post.contextNotes" :key="note._id" class="mb-1">
        <div>{{ note.summary }}</div>
        <div v-if="note.sources?.length" class="small mt-1">
          {{ t('post.sources') }}
          <a v-for="(src, idx) in note.sources" :key="idx" :href="src" target="_blank" rel="noopener" class="me-2">
            [{{ idx + 1 }}]
          </a>
        </div>
      </div>
    </div>

    <!-- Action Bar -->
    <div class="d-flex flex-wrap align-items-center justify-content-between pt-2 border-top gap-2" style="border-color: var(--veylo-border) !important">
      <div class="d-flex align-items-center gap-2">
        <button
          class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1"
          :class="{ 'text-primary border-primary': reacted }"
          @click="toggleReact"
        >
          <i :class="reacted ? 'bi bi-heart-fill text-danger' : 'bi bi-heart'"></i>
          <span v-if="!hideCounters">{{ likesCount }}</span>
        </button>

        <button class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1" @click="toggleComments">
          <i class="bi bi-chat"></i>
          <span v-if="!hideCounters">{{ commentsCount }}</span>
        </button>

        <button class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1" @click="repost">
          <i class="bi bi-repeat"></i>
          <span v-if="!hideCounters">{{ post.stats?.repostsCount || 0 }}</span>
        </button>

        <button
          class="btn btn-sm veylo-btn-ghost"
          :class="{ 'text-primary border-primary': bookmarked }"
          @click="toggleBookmark"
          :title="t('post.bookmark')"
        >
          <i :class="bookmarked ? 'bi bi-bookmark-fill' : 'bi bi-bookmark'"></i>
        </button>
      </div>

      <div class="d-flex align-items-center gap-2">
        <button class="btn btn-sm veylo-btn-ghost" @click="showContextForm = !showContextForm" :title="t('post.addCommunityContext')">
          <i class="bi bi-journal-plus"></i>
        </button>
        <button class="btn btn-sm veylo-btn-ghost" @click="reportPost" :title="t('post.report')">
          <i class="bi bi-flag"></i>
        </button>
      </div>
    </div>

    <!-- Add Context Form -->
    <div v-if="showContextForm" class="mt-2 p-2 rounded" style="background: var(--veylo-surface-2)">
      <input v-model="contextSummary" class="form-control form-control-sm mb-2" :placeholder="t('post.contextPlaceholder')" />
      <input v-model="contextSource" class="form-control form-control-sm mb-2" :placeholder="t('post.sourcePlaceholder')" />
      <button class="btn btn-sm veylo-btn-primary" @click="submitContext">{{ t('post.submitContext') }}</button>
    </div>

    <!-- Comments Drawer -->
    <div v-if="showComments" class="mt-3 pt-2 border-top" style="border-color: var(--veylo-border) !important">
      <div class="d-flex gap-2 mb-2">
        <input
          v-model="newComment"
          class="form-control form-control-sm"
          :placeholder="t('post.replyPlaceholder')"
          @keyup.enter="submitComment"
        />
        <button class="btn btn-sm veylo-btn-primary" @click="submitComment">{{ t('common.reply') }}</button>
      </div>
      <div v-for="c in comments" :key="c._id" class="p-2 rounded mb-1 small" style="background: var(--veylo-surface-2)">
        <div class="fw-semibold">
          {{ c.author?.fullName }}
          <span class="veylo-text-muted fw-normal">@{{ c.author?.username }}</span>
        </div>
        <div>{{ c.content }}</div>
      </div>
    </div>
  </article>

  <!-- Branded Delete Confirmation Modal -->
  <Teleport to="body">
    <div
      v-if="showDeleteConfirm"
      class="veylo-modal-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 1090"
      role="dialog"
      aria-modal="true"
      @click.self="closeDeleteConfirm"
    >
      <div class="veylo-card p-4" style="max-width: 420px; width: 100%">
        <div class="d-flex align-items-center gap-3 mb-3">
          <div
            class="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
            style="width: 44px; height: 44px; background: rgba(239, 68, 68, 0.14); color: var(--veylo-danger)"
          >
            <i class="bi bi-trash3-fill fs-5"></i>
          </div>
          <h5 class="fw-bold mb-0">{{ t('post.deleteConfirmTitle') }}</h5>
        </div>

        <p class="small veylo-text-muted mb-4" style="line-height: 1.55">
          {{ t('post.deleteConfirmBody') }}
        </p>

        <div class="d-flex justify-content-end gap-2">
          <button
            type="button"
            class="btn btn-sm veylo-btn-ghost px-3"
            :disabled="deleting"
            @click="closeDeleteConfirm"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-danger rounded-pill px-4 fw-semibold"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? t('post.deleting') : t('post.confirmDeleteBtn') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useRoute, useRouter } from 'vue-router';
import api from '@/services/api';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  post: { type: Object, required: true },
  defaultShowComments: { type: Boolean, default: false },
});
const emit = defineEmits(['deleted']);

const store = useStore();
const route = useRoute();
const router = useRouter();
const { lang, locale, t } = useI18n();

const hideCounters = computed(() => store.getters['auth/hideEngagementCounters']);
const isMine = computed(() => String(store.state.auth.user?.id) === String(props.post.author?._id));

const reacted = ref(Boolean(props.post.viewerReaction));
const likesCount = ref(props.post.stats?.likesCount || 0);
const commentsCount = ref(props.post.stats?.commentsCount || 0);
const bookmarked = ref(Boolean(props.post.viewerBookmarked));

const showComments = ref(false);
const comments = ref([]);
const newComment = ref('');

const translatedText = ref('');
const showTranslated = ref(false);
const whyReasons = ref([]);

const showContextForm = ref(false);
const contextSummary = ref('');
const contextSource = ref('');
const showDeleteConfirm = ref(false);
const deleting = ref(false);
const isDeletedLocal = ref(false);

const displayedText = computed(() =>
  showTranslated.value && translatedText.value ? translatedText.value : props.post.content
);

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(locale.value, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function toggleReact() {
  const { data } = await api.post(`/posts/${props.post._id}/react`, { type: 'like' });
  reacted.value = data.data.reacted;
  likesCount.value += data.data.reacted ? 1 : -1;
}

async function toggleComments() {
  showComments.value = !showComments.value;
  if (showComments.value && comments.value.length === 0) {
    const { data } = await api.get(`/posts/${props.post._id}/comments`);
    comments.value = data.data;
  }
}

async function submitComment() {
  if (!newComment.value.trim()) return;
  const { data } = await api.post(`/posts/${props.post._id}/comments`, { content: newComment.value });
  comments.value.push(data.data);
  commentsCount.value += 1;
  newComment.value = '';
}

async function repost() {
  await store.dispatch('feed/createPost', {
    content: t('post.repostedFrom', { username: props.post.author?.username }),
    repostOf: props.post._id,
    isQuoteRepost: true,
  });
  store.dispatch('ui/notify', { message: t('post.repostedToast'), variant: 'success' });
}

async function toggleBookmark() {
  const { data } = await api.post(`/posts/${props.post._id}/bookmark`);
  bookmarked.value = data.data.bookmarked;
  store.dispatch('ui/notify', {
    message: bookmarked.value ? t('post.savedBookmarkToast') : t('post.removedBookmarkToast'),
    variant: 'info',
  });
}

async function votePoll(optionId) {
  try {
    const { data } = await api.post(`/posts/${props.post._id}/poll/vote`, { optionId });
    props.post.poll.options = data.data.options;
  } catch (err) {
    store.dispatch('ui/notify', { message: err.response?.data?.error?.message || t('post.voteFailed'), variant: 'warning' });
  }
}

async function translatePost() {
  const targetLang = props.post.language === 'ar' ? 'en' : lang.value === 'ar' ? 'ar' : 'ar';
  const { data } = await api.post(`/posts/${props.post._id}/translate`, { targetLang });
  translatedText.value = data.data.translatedText;
  showTranslated.value = true;
}

async function toggleWhy() {
  if (whyReasons.value.length) {
    whyReasons.value = [];
    return;
  }
  const { data } = await api.get(`/posts/${props.post._id}/why-recommended`, {
    params: { lang: lang.value },
  });
  whyReasons.value = data.data.reasons;
}

async function submitContext() {
  if (contextSummary.value.trim().length < 10) return;
  const { data } = await api.post(`/posts/${props.post._id}/context-notes`, {
    summary: contextSummary.value,
    sources: contextSource.value.trim() ? [contextSource.value.trim()] : [],
  });
  props.post.contextNotes = data.data;
  contextSummary.value = '';
  contextSource.value = '';
  showContextForm.value = false;
  store.dispatch('ui/notify', { message: t('post.contextAddedToast'), variant: 'success' });
}

async function reportPost() {
  await api.post('/privacy/reports', {
    targetType: 'post',
    targetId: props.post._id,
    reason: 'other',
    details: t('post.reportedFromFeed'),
  });
  store.dispatch('ui/notify', { message: t('post.reportSubmittedToast'), variant: 'warning' });
}

function closeDeleteConfirm() {
  if (deleting.value) return;
  showDeleteConfirm.value = false;
}

function handleEscapeKey(e) {
  if (e.key === 'Escape' && showDeleteConfirm.value && !deleting.value) {
    showDeleteConfirm.value = false;
  }
}

async function confirmDelete() {
  deleting.value = true;
  try {
    await store.dispatch('feed/deletePost', props.post._id);
    showDeleteConfirm.value = false;
    isDeletedLocal.value = true;
    emit('deleted', props.post._id);
    store.dispatch('ui/notify', { message: t('post.deletedToast'), variant: 'secondary' });
    if (route?.name === 'post-detail') {
      router.push('/feed');
    }
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Failed to delete post',
      variant: 'danger',
    });
  } finally {
    deleting.value = false;
  }
}

onMounted(() => {
  if (props.defaultShowComments) {
    toggleComments();
  }
  window.addEventListener('keydown', handleEscapeKey);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleEscapeKey);
});
</script>
