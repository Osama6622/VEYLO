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
        <div
          v-if="isImage && previewUrl"
          class="mb-2 d-flex align-items-center justify-content-center rounded-3 overflow-hidden"
          :class="circular ? 'bg-transparent' : 'veylo-dropzone-preview-frame'"
        >
          <img
            :src="previewUrl"
            :class="circular ? 'rounded-circle border' : 'img-fluid rounded-3'"
            :style="previewImageStyle"
            :alt="modelValue.name"
          />
        </div>
        <video
          v-else-if="isVideo && previewUrl"
          :src="previewUrl"
          controls
          muted
          class="w-100 rounded-3 mb-2"
          :style="{ maxHeight: compact ? '160px' : '260px' }"
        ></video>
        <div class="d-flex flex-wrap align-items-center justify-content-center gap-2 small">
          <span class="text-truncate" style="max-width: 200px">{{ modelValue.name }}</span>
          <button
            v-if="canCropCurrent"
            type="button"
            class="btn btn-sm btn-outline-primary rounded-pill py-0 px-2"
            :title="t('cropper.adjustCrop')"
            @click.stop="reopenCropper"
          >
            <i class="bi bi-crop me-1"></i>{{ t('cropper.adjustCrop') }}
          </button>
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

    <ImageCropperModal
      :show="cropperOpen"
      :file="pendingCropFile"
      :aspect-ratio="aspectRatio"
      :circular="circular"
      :allow-ratio-switch="allowRatioSwitch"
      :max-output-width="maxOutputWidth"
      :min-recommended-width="minRecommendedWidth"
      @apply="onCropApply"
      @use-original="onCropUseOriginal"
      @cancel="onCropCancel"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import ImageCropperModal from '@/components/common/ImageCropperModal.vue';
import { useI18n } from '@/composables/useI18n';

const MAX_BYTES = 50 * 1024 * 1024;

const props = defineProps({
  modelValue: { type: Object, default: null },
  accept: { type: String, default: 'image/*,video/*' },
  label: { type: String, default: '' },
  compact: { type: Boolean, default: false },
  enableCrop: { type: Boolean, default: false },
  aspectRatio: { type: Number, default: 1 },
  circular: { type: Boolean, default: false },
  allowRatioSwitch: { type: Boolean, default: false },
  maxOutputWidth: { type: Number, default: 1440 },
  minRecommendedWidth: { type: Number, default: 400 },
});

const emit = defineEmits(['update:modelValue', 'select']);
const store = useStore();
const { t } = useI18n();

const inputRef = ref(null);
const isDragging = ref(false);
const previewUrl = ref('');
const cropperOpen = ref(false);
const pendingCropFile = ref(null);
const originalSourceFile = ref(null);

const isImage = computed(() => Boolean(props.modelValue?.type?.startsWith('image/')));
const isVideo = computed(() => Boolean(props.modelValue?.type?.startsWith('video/')));
const canCropCurrent = computed(() => {
  if (!props.enableCrop) return false;
  const f = originalSourceFile.value || props.modelValue;
  return Boolean(f?.type?.startsWith('image/') && f.type !== 'image/gif');
});

const previewImageStyle = computed(() => {
  if (props.circular) {
    return {
      width: '96px',
      height: '96px',
      objectFit: 'cover',
      borderColor: 'var(--veylo-border) !important',
    };
  }
  return {
    maxHeight: props.compact ? '150px' : '240px',
    maxWidth: '100%',
    width: 'auto',
    height: 'auto',
    objectFit: 'contain',
  };
});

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

function isCroppableImage(file) {
  return Boolean(file?.type?.startsWith('image/') && file.type !== 'image/gif');
}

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

function commitFile(file) {
  updatePreview(file);
  emit('update:modelValue', file);
  emit('select', file);
}

function handleFile(file) {
  if (!file) return;
  if (file.size > MAX_BYTES) {
    store.dispatch('ui/notify', { message: t('dropzone.fileTooLarge'), variant: 'warning' });
    return;
  }
  if (props.enableCrop && isCroppableImage(file)) {
    originalSourceFile.value = file;
    pendingCropFile.value = file;
    cropperOpen.value = true;
    return;
  }
  originalSourceFile.value = null;
  commitFile(file);
}

function reopenCropper() {
  const source = originalSourceFile.value || props.modelValue;
  if (!source || !isCroppableImage(source)) return;
  pendingCropFile.value = source;
  cropperOpen.value = true;
}

function onCropApply(croppedFile) {
  cropperOpen.value = false;
  pendingCropFile.value = null;
  commitFile(croppedFile);
}

function onCropUseOriginal(rawFile) {
  cropperOpen.value = false;
  pendingCropFile.value = null;
  commitFile(rawFile);
}

function onCropCancel() {
  cropperOpen.value = false;
  pendingCropFile.value = null;
  if (inputRef.value) inputRef.value.value = '';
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
  originalSourceFile.value = null;
  pendingCropFile.value = null;
  cropperOpen.value = false;
  if (inputRef.value) inputRef.value.value = '';
  emit('update:modelValue', null);
  emit('select', null);
}

watch(
  () => props.modelValue,
  (next) => {
    if (!next) {
      revokePreview();
      originalSourceFile.value = null;
    } else if (!previewUrl.value) {
      updatePreview(next);
    }
  }
);

defineExpose({ openPicker });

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
.veylo-dropzone-preview-frame {
  background: rgba(15, 23, 42, 0.06);
}
</style>
