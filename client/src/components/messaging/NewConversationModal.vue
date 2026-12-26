<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 1090"
      role="dialog"
      aria-modal="true"
      @click.self="emit('close')"
    >
      <div class="veylo-card p-4" style="max-width: 500px; width: 100%; max-height: 85vh; overflow-y: auto">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="fw-bold mb-0">{{ t('messaging.newChatTitle') }}</h5>
          <button type="button" class="btn btn-sm veylo-btn-ghost" @click="emit('close')">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <input
          v-model="query"
          type="search"
          class="form-control form-control-sm mb-3"
          :placeholder="t('messaging.searchPeoplePlaceholder')"
          @input="debouncedSearch"
        />

        <!-- Selected chips -->
        <div v-if="selectedUsers.length" class="mb-3">
          <div class="small veylo-text-muted mb-1">
            {{ t('messaging.selectedParticipants', { count: selectedUsers.length }) }}
          </div>
          <div class="d-flex flex-wrap gap-1">
            <span
              v-for="u in selectedUsers"
              :key="u._id"
              class="badge rounded-pill bg-primary d-inline-flex align-items-center gap-1 px-2 py-1"
            >
              {{ u.fullName }}
              <button
                type="button"
                class="btn-close btn-close-white"
                style="font-size: 0.55rem"
                @click="toggleUser(u)"
              ></button>
            </span>
          </div>
        </div>

        <!-- Group Name (when 2+ selected) -->
        <div v-if="selectedUsers.length >= 2" class="mb-3">
          <label class="form-label small fw-semibold">{{ t('messaging.groupNameLabel') }}</label>
          <input
            v-model="groupName"
            type="text"
            class="form-control form-control-sm"
            :placeholder="t('messaging.groupNamePlaceholder')"
          />
        </div>

        <!-- Users List -->
        <div class="d-flex flex-column gap-1 mb-3" style="max-height: 220px; overflow-y: auto">
          <button
            v-for="u in candidates"
            :key="u._id"
            type="button"
            class="btn btn-sm text-start d-flex align-items-center justify-content-between p-2 rounded"
            :style="{
              background: isSelected(u._id) ? 'rgba(79, 70, 229, 0.14)' : 'var(--veylo-surface-2)',
              color: 'var(--veylo-text)',
            }"
            @click="toggleUser(u)"
          >
            <span class="d-flex align-items-center gap-2">
              <img
                :src="u.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${u.username}`"
                class="veylo-avatar"
                style="width: 32px; height: 32px"
              />
              <span>
                <span class="fw-semibold d-block small">{{ u.fullName }}</span>
                <span class="veylo-text-muted" style="font-size: 0.72rem">@{{ u.username }}</span>
              </span>
            </span>
            <i :class="isSelected(u._id) ? 'bi bi-check-circle-fill text-primary' : 'bi bi-circle'"></i>
          </button>
        </div>

        <!-- Options -->
        <div class="border-top pt-3 mb-3" style="border-color: var(--veylo-border) !important">
          <div class="form-check form-switch small mb-2">
            <input id="newChatE2ee" v-model="isEncrypted" type="checkbox" class="form-check-input" :disabled="selectedUsers.length >= 2" />
            <label for="newChatE2ee" class="form-check-label">{{ t('messaging.enableE2eeSwitch') }}</label>
          </div>
          <div class="d-flex align-items-center justify-content-between gap-2 small">
            <label class="fw-semibold">{{ t('messaging.disappearingLabel') }}</label>
            <select v-model.number="disappearingSeconds" class="form-select form-select-sm w-auto">
              <option :value="0">{{ t('messaging.disappearingOff') }}</option>
              <option :value="3600">{{ t('messaging.disappearing1h') }}</option>
              <option :value="86400">{{ t('messaging.disappearing24h') }}</option>
              <option :value="604800">{{ t('messaging.disappearing7d') }}</option>
            </select>
          </div>
        </div>

        <div class="d-flex justify-content-end gap-2">
          <button type="button" class="btn btn-sm veylo-btn-ghost px-3" @click="emit('close')">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="btn btn-sm veylo-btn-primary px-4"
            :disabled="!selectedUsers.length || creating"
            @click="createConversation"
          >
            {{ creating ? t('common.loading') : t('messaging.startConversationBtn') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, watch } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  show: { type: Boolean, default: false },
});
const emit = defineEmits(['close', 'created']);

const store = useStore();
const { t } = useI18n();

const query = ref('');
const candidates = ref([]);
const selectedUsers = ref([]);
const groupName = ref('');
const isEncrypted = ref(false);
const disappearingSeconds = ref(0);
const creating = ref(false);

let timer = null;

function isSelected(id) {
  return selectedUsers.value.some((u) => String(u._id) === String(id));
}

function toggleUser(u) {
  if (isSelected(u._id)) {
    selectedUsers.value = selectedUsers.value.filter((x) => String(x._id) !== String(u._id));
  } else {
    selectedUsers.value.push(u);
  }
  if (selectedUsers.value.length >= 2) {
    isEncrypted.value = false;
  }
}

async function loadSuggested() {
  try {
    const { data } = await api.get('/users/suggested');
    const me = String(store.state.auth.user?.id || '');
    candidates.value = (data.data || []).filter((u) => String(u._id) !== me);
  } catch {
    candidates.value = [];
  }
}

function debouncedSearch() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!query.value.trim()) {
      await loadSuggested();
      return;
    }
    try {
      const { data } = await api.get('/explore/search', {
        params: { q: query.value.trim(), type: 'people' },
      });
      const me = String(store.state.auth.user?.id || '');
      candidates.value = (data.data?.people || []).filter((u) => String(u._id) !== me);
    } catch {
      // ignore
    }
  }, 250);
}

async function createConversation() {
  if (!selectedUsers.value.length) return;
  creating.value = true;
  try {
    const isGroup = selectedUsers.value.length >= 2;
    const { data } = await api.post('/messaging/conversations', {
      participantIds: selectedUsers.value.map((u) => u._id),
      type: isGroup ? 'group' : 'direct',
      name: isGroup ? groupName.value.trim() : '',
      isEncrypted: isGroup ? false : isEncrypted.value,
      disappearingSeconds: disappearingSeconds.value,
    });
    selectedUsers.value = [];
    groupName.value = '';
    query.value = '';
    emit('created', data.data);
    emit('close');
  } finally {
    creating.value = false;
  }
}

watch(
  () => props.show,
  (val) => {
    if (val) {
      loadSuggested();
    }
  },
  { immediate: true }
);
</script>
