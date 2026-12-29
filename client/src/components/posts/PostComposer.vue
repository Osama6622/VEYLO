<template>
  <div class="veylo-card p-3 mb-4">
    <div class="d-flex gap-3">
      <img
        :src="user?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${user?.username}`"
        class="veylo-avatar flex-shrink-0"
        :class="{ 'veylo-avatar-verified': user?.isVerifiedHuman }"
        alt=""
      />
      <div class="flex-grow-1 position-relative">
        <div v-if="draftRestored" class="d-flex align-items-center justify-content-between small mb-2 px-2 py-1 rounded" style="background: var(--veylo-surface-2)">
          <span class="veylo-text-muted"><i class="bi bi-file-earmark-check text-primary me-1"></i> {{ t('composer.draftRestored') }}</span>
          <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" @click="clearDraft">
            {{ t('composer.clearDraft') }}
          </button>
        </div>

        <input
          v-if="postType === 'article'"
          v-model="articleTitle"
          type="text"
          class="form-control mb-2 fw-bold"
          :placeholder="t('composer.articleHeadline')"
        />
        <textarea
          ref="textareaRef"
          v-model="content"
          rows="3"
          class="form-control border-0 mb-2"
          :placeholder="t('feed.placeholder')"
          @input="handleCursorSuggest"
          @click="handleCursorSuggest"
          @keydown.esc="closeSuggestions"
        ></textarea>

        <!-- @mention / #hashtag Typeahead Dropdown -->
        <div
          v-if="suggestions.length > 0 && suggestType"
          class="veylo-card shadow-sm border p-1 mb-2 position-absolute w-100"
          style="z-index: 1020; max-width: 320px"
        >
          <div class="small fw-semibold px-2 py-1 veylo-text-muted">
            {{ suggestType === 'mention' ? t('composer.mentionSuggestions') : t('composer.hashtagSuggestions') }}
          </div>
          <button
            v-for="item in suggestions"
            :key="suggestType === 'mention' ? item._id : item.tag"
            type="button"
            class="btn btn-sm w-100 text-start d-flex align-items-center gap-2 veylo-btn-ghost border-0 rounded-2 px-2 py-1"
            @mousedown.prevent="applySuggestion(item)"
          >
            <template v-if="suggestType === 'mention'">
              <img
                :src="item.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${item.username}`"
                class="veylo-avatar"
                style="width: 24px; height: 24px"
                alt=""
              />
              <span class="fw-semibold">{{ item.fullName }}</span>
              <span class="small veylo-text-muted">@{{ item.username }}</span>
            </template>
            <template v-else>
              <i class="bi bi-hash text-primary"></i>
              <span class="fw-semibold">{{ item.tag }}</span>
              <span class="small veylo-text-muted ms-auto">{{ item.postsCount }}</span>
            </template>
          </button>
        </div>

        <!-- Poll Builder -->
        <div v-if="showPoll" class="p-2 rounded mb-2" style="background: var(--veylo-surface-2)">
          <input v-model="pollQuestion" class="form-control form-control-sm mb-2" :placeholder="t('composer.pollQuestion')" />
          <div class="d-flex flex-column gap-1">
            <input
              v-for="(_, idx) in pollOptions"
              :key="idx"
              v-model="pollOptions[idx]"
              class="form-control form-control-sm"
              :placeholder="t('composer.optionN', { n: idx + 1 })"
            />
          </div>
          <button type="button" class="btn btn-link btn-sm p-0 mt-1" @click="pollOptions.push('')" v-if="pollOptions.length < 4">
            {{ t('composer.addOption') }}
          </button>
        </div>

        <!-- Optional Image URL / Drag & Drop Upload -->
        <div v-if="showMedia" class="mb-2 d-flex flex-column gap-2">
          <MediaDropzone v-model="selectedFile" accept="image/*,video/*" compact />
          <input v-model="mediaUrl" class="form-control form-control-sm" :placeholder="t('composer.mediaUrlPlaceholder')" />
        </div>

        <!-- Audience, Type & Submit -->
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top" style="border-color: var(--veylo-border) !important">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <EmojiPickerButton placement="bottom" align="start" @select="insertEmoji" />
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="showMedia = !showMedia" :title="t('composer.addMedia')">
              <i class="bi bi-image"></i>
            </button>
            <button type="button" class="btn btn-sm veylo-btn-ghost" @click="showPoll = !showPoll" :title="t('composer.createPoll')">
              <i class="bi bi-bar-chart-steps"></i>
            </button>
            <button
              type="button"
              class="btn btn-sm veylo-btn-ghost"
              :class="{ 'border-primary text-primary': postType === 'article' }"
              @click="postType = postType === 'article' ? 'text' : 'article'"
              :title="t('composer.longFormArticle')"
            >
              <i class="bi bi-file-earmark-richtext"></i>
            </button>

            <select v-model="visibility" class="form-select form-select-sm w-auto">
              <option value="public">🌍 {{ t('common.public') }}</option>
              <option value="followers">👥 {{ t('common.followers') }}</option>
              <option value="friends">💜 {{ t('common.friends') }}</option>
              <option value="circle" v-if="circles.length > 0">⭕ {{ t('composer.veyloCircle') }}</option>
              <option value="private">🔒 {{ t('common.onlyMe') }}</option>
            </select>

            <select v-if="visibility === 'circle'" v-model="circleId" class="form-select form-select-sm w-auto">
              <option v-for="c in circles" :key="c._id" :value="c._id">{{ c.name }}</option>
            </select>
          </div>

          <button
            type="button"
            class="btn btn-sm veylo-btn-primary px-4"
            :disabled="submitting"
            @click="submitPost"
          >
            {{ submitting ? t('composer.publishing') : t('feed.publish') }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import MediaDropzone from '@/components/common/MediaDropzone.vue';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import { insertTextAtCursor } from '@/helpers/emoji';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  groupId: { type: String, default: null },
});
const emit = defineEmits(['created']);

const store = useStore();
const { t } = useI18n();
const user = computed(() => store.state.auth.user);
const draftKey = computed(() => `veylo_draft_${props.groupId || 'home'}`);

const textareaRef = ref(null);
const content = ref('');
const articleTitle = ref('');
const postType = ref('text');
const visibility = ref(props.groupId ? 'group' : 'public');
const circleId = ref('');
const circles = ref([]);
const showPoll = ref(false);
const pollQuestion = ref('');
const pollOptions = ref(['', '']);
const showMedia = ref(false);
const mediaUrl = ref('');
const selectedFile = ref(null);
const submitting = ref(false);
const draftRestored = ref(false);

const suggestType = ref('');
const suggestRange = ref(null);
const suggestions = ref([]);
let suggestTimer = null;
let hydratingDraft = true;

watch(
  [content, articleTitle, postType, pollQuestion, pollOptions, visibility],
  () => {
    if (hydratingDraft) return;
    const hasData =
      content.value.trim() ||
      articleTitle.value.trim() ||
      pollQuestion.value.trim();
    if (!hasData) {
      localStorage.removeItem(draftKey.value);
      return;
    }
    try {
      localStorage.setItem(
        draftKey.value,
        JSON.stringify({
          content: content.value,
          articleTitle: articleTitle.value,
          postType: postType.value,
          pollQuestion: pollQuestion.value,
          pollOptions: pollOptions.value,
          visibility: visibility.value,
        })
      );
    } catch {
      // ignore storage quota errors
    }
  },
  { deep: true }
);

function restoreDraft() {
  try {
    const raw = localStorage.getItem(draftKey.value);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed.content || parsed.articleTitle || parsed.pollQuestion) {
      content.value = parsed.content || '';
      articleTitle.value = parsed.articleTitle || '';
      postType.value = parsed.postType || 'text';
      pollQuestion.value = parsed.pollQuestion || '';
      if (Array.isArray(parsed.pollOptions) && parsed.pollOptions.length >= 2) {
        pollOptions.value = parsed.pollOptions;
      }
      if (parsed.pollQuestion) showPoll.value = true;
      if (parsed.visibility && !props.groupId) visibility.value = parsed.visibility;
      draftRestored.value = true;
    }
  } catch {
    localStorage.removeItem(draftKey.value);
  }
}

function clearDraft() {
  content.value = '';
  articleTitle.value = '';
  postType.value = 'text';
  pollQuestion.value = '';
  pollOptions.value = ['', ''];
  showPoll.value = false;
  draftRestored.value = false;
  localStorage.removeItem(draftKey.value);
}

function closeSuggestions() {
  suggestType.value = '';
  suggestRange.value = null;
  suggestions.value = [];
}

function handleCursorSuggest() {
  const el = textareaRef.value;
  if (!el) return closeSuggestions();
  const cursor = el.selectionStart ?? content.value.length;
  const before = content.value.slice(0, cursor);

  const mentionMatch = before.match(/(?:^|\s)@([A-Za-z0-9_]{1,25})$/);
  const hashtagMatch = before.match(/(?:^|\s)#([\p{L}\p{N}_]{1,25})$/u);

  let nextType = '';
  let query = '';
  let start = 0;

  if (mentionMatch) {
    nextType = 'mention';
    query = mentionMatch[1];
    start = cursor - query.length - 1;
  } else if (hashtagMatch) {
    nextType = 'hashtag';
    query = hashtagMatch[1];
    start = cursor - query.length - 1;
  } else {
    return closeSuggestions();
  }

  suggestType.value = nextType;
  suggestRange.value = { start, end: cursor };

  clearTimeout(suggestTimer);
  suggestTimer = setTimeout(async () => {
    try {
      const { data } = await api.get('/explore/suggest', {
        params: { type: nextType, q: query },
      });
      if (suggestType.value === nextType) {
        suggestions.value = data.data || [];
      }
    } catch {
      suggestions.value = [];
    }
  }, 180);
}

function applySuggestion(item) {
  if (!suggestRange.value) return;
  const insertion = suggestType.value === 'mention' ? `@${item.username} ` : `#${item.tag} `;
  const { start, end } = suggestRange.value;
  content.value = content.value.slice(0, start) + insertion + content.value.slice(end);
  closeSuggestions();
  const nextCursor = start + insertion.length;
  setTimeout(() => {
    textareaRef.value?.focus();
    textareaRef.value?.setSelectionRange(nextCursor, nextCursor);
  }, 0);
}

function insertEmoji(emoji) {
  const { value, cursor } = insertTextAtCursor(textareaRef.value, content.value, emoji);
  content.value = value;
  setTimeout(() => {
    textareaRef.value?.focus();
    textareaRef.value?.setSelectionRange(cursor, cursor);
  }, 0);
}

onMounted(async () => {
  restoreDraft();
  hydratingDraft = false;
  try {
    const { data } = await api.get('/circles');
    circles.value = data.data.owned || [];
    if (circles.value.length > 0) circleId.value = circles.value[0]._id;
  } catch {
    // ignore
  }
});

onUnmounted(() => {
  clearTimeout(suggestTimer);
});

async function submitPost() {
  if (!content.value.trim() && !pollQuestion.value.trim() && !mediaUrl.value.trim() && !selectedFile.value) return;
  submitting.value = true;
  try {
    let payload;
    if (selectedFile.value) {
      payload = new FormData();
      payload.append('content', content.value);
      payload.append('type', postType.value);
      payload.append('visibility', visibility.value);
      if (articleTitle.value) payload.append('articleTitle', articleTitle.value);
      if (visibility.value === 'circle' && circleId.value) payload.append('circleId', circleId.value);
      if (props.groupId) payload.append('groupId', props.groupId);
      payload.append('media', selectedFile.value);
    } else {
      payload = {
        content: content.value,
        type: postType.value,
        articleTitle: articleTitle.value,
        visibility: visibility.value,
        circleId: visibility.value === 'circle' ? circleId.value : null,
        groupId: props.groupId || null,
        mediaUrls: mediaUrl.value.trim() ? [mediaUrl.value.trim()] : [],
        ...(showPoll.value && pollQuestion.value.trim()
          ? { pollQuestion: pollQuestion.value, pollOptions: pollOptions.value.filter(Boolean) }
          : {}),
      };
    }

    const created = await store.dispatch('feed/createPost', payload);
    clearDraft();
    showMedia.value = false;
    mediaUrl.value = '';
    selectedFile.value = null;
    closeSuggestions();
    store.dispatch('ui/notify', { message: t('composer.publishedToast'), variant: 'success' });
    emit('created', created);
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || t('composer.publishError'),
      variant: 'danger',
    });
  } finally {
    submitting.value = false;
  }
}
</script>
