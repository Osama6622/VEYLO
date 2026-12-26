<template>
  <div class="veylo-card p-3 mb-4">
    <div class="d-flex gap-3">
      <img
        :src="user?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${user?.username}`"
        class="veylo-avatar flex-shrink-0"
        :class="{ 'veylo-avatar-verified': user?.isVerifiedHuman }"
        alt=""
      />
      <div class="flex-grow-1">
        <input
          v-if="postType === 'article'"
          v-model="articleTitle"
          type="text"
          class="form-control mb-2 fw-bold"
          :placeholder="t('composer.articleHeadline')"
        />
        <textarea
          v-model="content"
          rows="3"
          class="form-control border-0 mb-2"
          :placeholder="t('feed.placeholder')"
        ></textarea>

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

        <!-- Optional Image URL / File -->
        <div v-if="showMedia" class="mb-2 d-flex gap-2">
          <input v-model="mediaUrl" class="form-control form-control-sm" :placeholder="t('composer.mediaUrlPlaceholder')" />
          <input type="file" ref="fileInput" class="form-control form-control-sm" accept="image/*,video/*" @change="onFile" />
        </div>

        <!-- Audience, Type & Submit -->
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top" style="border-color: var(--veylo-border) !important">
          <div class="d-flex flex-wrap align-items-center gap-2">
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
import { ref, computed, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  groupId: { type: String, default: null },
});
const emit = defineEmits(['created']);

const store = useStore();
const { t } = useI18n();
const user = computed(() => store.state.auth.user);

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

onMounted(async () => {
  try {
    const { data } = await api.get('/circles');
    circles.value = data.data.owned || [];
    if (circles.value.length > 0) circleId.value = circles.value[0]._id;
  } catch {
    // ignore
  }
});

function onFile(e) {
  selectedFile.value = e.target.files?.[0] || null;
}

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
    content.value = '';
    articleTitle.value = '';
    pollQuestion.value = '';
    pollOptions.value = ['', ''];
    showPoll.value = false;
    showMedia.value = false;
    mediaUrl.value = '';
    selectedFile.value = null;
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
