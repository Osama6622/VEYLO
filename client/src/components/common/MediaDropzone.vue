<template>
  <div
    class="veylo-dropzone rounded-3 text-center position-relative"
    :class="[
      compact ? 'p-2' : 'p-4',
      isDragging ? 'veylo-dropzone-active' : '',
    ]"
    role="button"
    tabindex="0"
    @click="openPicker"
    @keyup.enter="openPicker"
    @keyup.space.prevent="openPicker"
    @dragenter.prevent="isDragging = true"
    @dragover.prevent="isDragging = true"
    @dragleave.prevent="isDragging = false"
    @drop.prevent="onDrop"
  >
    <input
      ref="inputRef"
      type="file"
      class="d-none"
      :accept="accept"
      @change="onInputChange"
    />

    <template v-if="modelValue">
      <div class="position-relative d-inline-block w-100" @click.stop>
        <img
          v-if="isImage && previewUrl"
          :src="previewUrl"
          class="img-fluid rounded-3 mb-2"
          :style="{ maxHeight: compact ? '140px' : '240px', objectFit: 'cover' }"
          :alt="modelValue.name"
        />
        <video
          v-else-if="isVideo && previewUrl"
          :src="previewUrl"
          controls
          muted
          class="w-100 rounded-3 mb-2"
          :style="{ maxHeight: compact ? '160px' : '260px' }"
        ></video>
        <div class="d-flex align-items-center justify-content-center gap-2 small">
          <span class="text-truncate" style="max-width: 240px">{{ modelValue.name }}</span>
          <button
            type="button"
            class="btn btn-sm btn-outline-danger rounded-pill py-0 px-2"
            :title="t('dropzone.removeFile')"
            @click.stop="clearFile"
          >
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <i :class="[iconClass, compact ? 'fs-4' : 'fs-2', 'text-primary d-block mb-1']"></i>
      <div class="small fw-semibold">{{ resolvedLabel }}</div>
      <div v-if="!compact" class="small veylo-text-muted mt-1">{{ t('dropzone.maxSizeHint') }}</div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from '@/composables/useI18n';

const MAX_BYTES = 50 * 1024 * 1024;

const props = defineProps({
  modelValue: { type: Object, default: null },
  accept: { type: String, default: 'image/*,video/*' },
  label: { type: String, default: '' },
  compact: { type: Boolean, default: false },
});

const emit = defineEmits(['update:modelValue', 'select']);
const store = useStore();
const { t } = useI18n();

const inputRef = ref(null);
const isDragging = ref(false);
const previewUrl = ref('');

const isImage = computed(() => Boolean(props.modelValue?.type?.startsWith('image/')));
const isVideo = computed(() => Boolean(props.modelValue?.type?.startsWith('video/')));

const iconClass = computed(() => {
  if (props.accept === 'video/*') return 'bi bi-camera-video';
  if (props.accept === 'image/*') return 'bi bi-image';
  return 'bi bi-cloud-arrow-up';
});

const resolvedLabel = computed(() => {
  if (props.label) return props.label;
  if (props.accept === 'video/*') return t('dropzone.dragOrClickVideo');
  if (props.accept === 'image/*') return t('dropzone.dragOrClickImage');
  return t('dropzone.dragOrClickMedia');
});

function revokePreview() {
  if (previewUrl.value && typeof URL?.revokeObjectURL === 'function') {
    URL.revokeObjectURL(previewUrl.value);
  }
  previewUrl.value = '';
}

function updatePreview(file) {
  revokePreview();
  if (file && typeof URL?.createObjectURL === 'function') {
    previewUrl.value = URL.createObjectURL(file);
  }
}

function openPicker() {
  inputRef.value?.click();
}

function handleFile(file) {
  if (!file) return;
  if (file.size > MAX_BYTES) {
    store.dispatch('ui/notify', { message: t('dropzone.fileTooLarge'), variant: 'warning' });
    return;
  }
  updatePreview(file);
  emit('update:modelValue', file);
  emit('select', file);
}

function onInputChange(e) {
  const file = e.target.files?.[0] || null;
  handleFile(file);
}

function onDrop(e) {
  isDragging.value = false;
  const file = e.dataTransfer?.files?.[0] || null;
  handleFile(file);
}

function clearFile() {
  revokePreview();
  if (inputRef.value) inputRef.value.value = '';
  emit('update:modelValue', null);
  emit('select', null);
}

watch(
  () => props.modelValue,
  (next) => {
    if (!next) {
      revokePreview();
    } else if (!previewUrl.value) {
      updatePreview(next);
    }
  }
);

onUnmounted(revokePreview);
</script>

<style scoped>
.veylo-dropzone {
  border: 2px dashed var(--veylo-border);
  background: var(--veylo-surface-2);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.veylo-dropzone:hover,
.veylo-dropzone-active {
  border-color: var(--veylo-primary);
  background: rgba(79, 70, 229, 0.08);
}
</style>
