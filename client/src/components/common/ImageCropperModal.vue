<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="veylo-cropper-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="t('cropper.title')"
      @mousedown.self="emitCancel"
    >
      <div class="veylo-cropper-dialog shadow-lg">
        <!-- Header -->
        <div class="veylo-cropper-header d-flex align-items-center justify-content-between px-3 py-2">
          <div class="d-flex align-items-center gap-2 min-w-0">
            <i class="bi bi-crop" style="color: #818cf8"></i>
            <h6 class="mb-0 fw-bold text-truncate">{{ t('cropper.title') }}</h6>
          </div>
          <button
            type="button"
            class="btn-close btn-close-white"
            :aria-label="t('common.close')"
            @click="emitCancel"
          ></button>
        </div>

        <!-- Aspect Ratio Presets -->
        <div
          v-if="allowRatioSwitch"
          class="d-flex flex-wrap align-items-center justify-content-center gap-2 px-3 pt-2 pb-1"
        >
          <button
            v-for="preset in ratioPresets"
            :key="preset.key"
            type="button"
            class="btn btn-sm rounded-pill px-3 py-1 veylo-cropper-ratio-btn"
            :class="{ active: selectedRatioKey === preset.key }"
            @click="selectPreset(preset.key)"
          >
            {{ preset.label }}
          </button>
        </div>

        <!-- Interactive Crop Stage -->
        <div class="veylo-cropper-stage-wrap px-3 py-3">
          <div
            class="veylo-cropper-stage"
            :style="{ width: `${stageSize}px`, height: `${stageSize}px` }"
          >
            <div
              class="veylo-cropper-viewport"
              :style="{ width: `${cropW}px`, height: `${cropH}px` }"
              :class="{ 'is-dragging': isDragging }"
              @pointerdown="onPointerDown"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="onPointerUp"
              @wheel.prevent="onWheel"
            >
              <img
                v-if="imageSrc"
                ref="imgRef"
                :src="imageSrc"
                class="veylo-cropper-image"
                :style="imageStyle"
                draggable="false"
                alt=""
                @load="onImageLoad"
              />

              <!-- Rule-of-thirds grid overlay -->
              <div class="veylo-cropper-grid" aria-hidden="true">
                <span class="grid-v grid-v-1"></span>
                <span class="grid-v grid-v-2"></span>
                <span class="grid-h grid-h-1"></span>
                <span class="grid-h grid-h-2"></span>
              </div>

              <!-- Circular spotlight mask for avatars -->
              <div v-if="circular" class="veylo-cropper-circle-mask" aria-hidden="true"></div>
            </div>
          </div>

          <!-- Hints & Resolution Telemetry -->
          <div class="d-flex flex-wrap align-items-center justify-content-center gap-2 mt-2 small">
            <span class="veylo-cropper-hint">
              <i class="bi bi-arrows-move me-1"></i>{{ t('cropper.dragHint') }}
            </span>
            <span v-if="hasImageMeta" class="badge bg-dark border border-secondary text-light fw-normal">
              {{ natW }} × {{ natH }}
            </span>
            <span v-if="hasImageMeta" class="badge fw-normal" style="background: rgba(99, 102, 241, 0.22); color: #a5b4fc">
              {{ t('cropper.outputSize', { width: outputDimensions.w, height: outputDimensions.h }) }}
            </span>
          </div>

          <!-- Low Resolution Warning -->
          <div
            v-if="isLowRes"
            class="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 mt-2 mb-0 small"
            role="alert"
          >
            <i class="bi bi-exclamation-triangle-fill flex-shrink-0"></i>
            <span>{{ t('cropper.lowResWarning') }}</span>
          </div>
        </div>

        <!-- Zoom & Transform Controls -->
        <div class="px-3 pb-2">
          <div class="d-flex flex-wrap align-items-center gap-3">
            <div class="d-flex align-items-center gap-2 flex-grow-1" style="min-width: 180px">
              <i class="bi bi-zoom-out veylo-cropper-icon"></i>
              <label class="visually-hidden" for="veyloCropZoom">{{ t('cropper.zoom') }}</label>
              <input
                id="veyloCropZoom"
                v-model.number="zoom"
                type="range"
                class="form-range mb-0 flex-grow-1"
                min="1"
                max="3"
                step="0.02"
              />
              <i class="bi bi-zoom-in veylo-cropper-icon"></i>
              <span class="small text-light text-nowrap" style="min-width: 38px">
                {{ zoom.toFixed(1) }}×
              </span>
            </div>

            <div class="d-flex align-items-center gap-2">
              <button
                type="button"
                class="btn btn-sm btn-outline-light rounded-pill px-3"
                @click="rotate90"
              >
                <i class="bi bi-arrow-clockwise me-1"></i>{{ t('cropper.rotate') }}
              </button>
              <button
                type="button"
                class="btn btn-sm btn-outline-light rounded-pill px-3"
                @click="resetTransform"
              >
                <i class="bi bi-arrow-counterclockwise me-1"></i>{{ t('cropper.reset') }}
              </button>
            </div>
          </div>
        </div>

        <!-- Footer Actions -->
        <div class="veylo-cropper-footer d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-3">
          <button
            type="button"
            class="btn btn-sm btn-outline-light rounded-pill px-3"
            @click="emitUseOriginal"
          >
            {{ t('cropper.useOriginal') }}
          </button>
          <div class="d-flex align-items-center gap-2">
            <button
              type="button"
              class="btn btn-sm btn-secondary rounded-pill px-3"
              @click="emitCancel"
            >
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="btn btn-sm veylo-btn-primary rounded-pill px-4"
              :disabled="exporting || !file"
              @click="applyCrop"
            >
              <span v-if="exporting" class="spinner-border spinner-border-sm me-1"></span>
              {{ t('cropper.apply') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  show: { type: Boolean, required: true },
  file: { type: Object, default: null },
  aspectRatio: { type: Number, default: 1 },
  circular: { type: Boolean, default: false },
  allowRatioSwitch: { type: Boolean, default: false },
  maxOutputWidth: { type: Number, default: 1440 },
  minRecommendedWidth: { type: Number, default: 400 },
});

const emit = defineEmits(['apply', 'use-original', 'cancel']);
const { t } = useI18n();

const imgRef = ref(null);
const imageSrc = ref('');
const natW = ref(0);
const natH = ref(0);
const zoom = ref(1);
const rotation = ref(0);
const offsetX = ref(0);
const offsetY = ref(0);
const isDragging = ref(false);
const exporting = ref(false);
const stageSize = ref(getStageSize());
const selectedRatioKey = ref(resolveInitialRatioKey());

let dragStartX = 0;
let dragStartY = 0;
let startOffsetX = 0;
let startOffsetY = 0;
let activePointerId = null;

function getStageSize() {
  if (typeof window !== 'undefined' && window.innerWidth < 576) {
    return 280;
  }
  return 340;
}

function resolveInitialRatioKey() {
  if (!props.allowRatioSwitch) return 'prop';
  const r = props.aspectRatio;
  if (Math.abs(r - 1) < 0.02) return '1:1';
  if (Math.abs(r - 0.8) < 0.02) return '4:5';
  if (Math.abs(r - 16 / 9) < 0.05) return '16:9';
  if (Math.abs(r - 9 / 16) < 0.05) return '9:16';
  return 'original';
}

const ratioPresets = computed(() => [
  { key: 'original', label: t('cropper.ratios.original'), value: null },
  { key: '1:1', label: t('cropper.ratios.square'), value: 1 },
  { key: '4:5', label: t('cropper.ratios.portrait'), value: 4 / 5 },
  { key: '16:9', label: t('cropper.ratios.landscape'), value: 16 / 9 },
  { key: '9:16', label: t('cropper.ratios.story'), value: 9 / 16 },
]);

const hasImageMeta = computed(() => natW.value > 0 && natH.value > 0);

const effDims = computed(() => {
  if (rotation.value % 180 === 0) {
    return { w: natW.value, h: natH.value };
  }
  return { w: natH.value, h: natW.value };
});

const activeRatio = computed(() => {
  if (props.allowRatioSwitch) {
    if (selectedRatioKey.value === 'original') {
      if (effDims.value.w > 0 && effDims.value.h > 0) {
        return effDims.value.w / effDims.value.h;
      }
      return props.aspectRatio || 1;
    }
    const preset = ratioPresets.value.find((p) => p.key === selectedRatioKey.value);
    if (preset?.value) return preset.value;
  }
  return props.aspectRatio > 0 ? props.aspectRatio : 1;
});

const cropBox = computed(() => {
  const s = stageSize.value;
  const r = activeRatio.value;
  if (r >= 1) {
    return { w: s, h: s / r };
  }
  return { w: s * r, h: s };
});

const cropW = computed(() => cropBox.value.w);
const cropH = computed(() => cropBox.value.h);

const baseScale = computed(() => {
  if (!hasImageMeta.value) return 1;
  return Math.max(cropW.value / effDims.value.w, cropH.value / effDims.value.h);
});

const displayScale = computed(() => baseScale.value * zoom.value);

const srcCropW = computed(() => {
  if (!hasImageMeta.value || displayScale.value <= 0) return 0;
  return cropW.value / displayScale.value;
});

const outputDimensions = computed(() => {
  if (!hasImageMeta.value || srcCropW.value <= 0) {
    return { w: 0, h: 0 };
  }
  const w = Math.max(1, Math.min(props.maxOutputWidth, Math.round(srcCropW.value)));
  const h = Math.max(1, Math.round(w / activeRatio.value));
  return { w, h };
});

const isLowRes = computed(() => hasImageMeta.value && srcCropW.value < props.minRecommendedWidth);

const imageStyle = computed(() => {
  if (!hasImageMeta.value) {
    return { opacity: 0 };
  }
  return {
    width: `${natW.value}px`,
    height: `${natH.value}px`,
    transform: `translate(-50%, -50%) translate(${offsetX.value}px, ${offsetY.value}px) scale(${displayScale.value}) rotate(${rotation.value}deg)`,
    opacity: 1,
  };
});

function clampOffsets() {
  if (!hasImageMeta.value) return;
  const maxOffsetX = Math.max(0, (effDims.value.w * displayScale.value - cropW.value) / 2);
  const maxOffsetY = Math.max(0, (effDims.value.h * displayScale.value - cropH.value) / 2);
  offsetX.value = Math.max(-maxOffsetX, Math.min(maxOffsetX, offsetX.value));
  offsetY.value = Math.max(-maxOffsetY, Math.min(maxOffsetY, offsetY.value));
}

function revokeImageSrc() {
  if (imageSrc.value && typeof URL?.revokeObjectURL === 'function') {
    URL.revokeObjectURL(imageSrc.value);
  }
  imageSrc.value = '';
}

function loadFile(file) {
  revokeImageSrc();
  natW.value = 0;
  natH.value = 0;
  resetTransform();
  selectedRatioKey.value = resolveInitialRatioKey();
  if (file && typeof URL?.createObjectURL === 'function') {
    imageSrc.value = URL.createObjectURL(file);
  }
}

function onImageLoad(e) {
  const el = e.target;
  natW.value = el.naturalWidth || 0;
  natH.value = el.naturalHeight || 0;
  offsetX.value = 0;
  offsetY.value = 0;
  zoom.value = 1;
  clampOffsets();
}

function selectPreset(key) {
  selectedRatioKey.value = key;
  offsetX.value = 0;
  offsetY.value = 0;
  clampOffsets();
}

function rotate90() {
  rotation.value = (rotation.value + 90) % 360;
  offsetX.value = 0;
  offsetY.value = 0;
  clampOffsets();
}

function resetTransform() {
  zoom.value = 1;
  rotation.value = 0;
  offsetX.value = 0;
  offsetY.value = 0;
}

function onPointerDown(e) {
  if (!hasImageMeta.value) return;
  isDragging.value = true;
  activePointerId = e.pointerId;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  startOffsetX = offsetX.value;
  startOffsetY = offsetY.value;
  if (typeof e.currentTarget?.setPointerCapture === 'function') {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture issues
    }
  }
}

function onPointerMove(e) {
  if (!isDragging.value) return;
  if (activePointerId !== null && e.pointerId !== activePointerId) return;
  offsetX.value = startOffsetX + (e.clientX - dragStartX);
  offsetY.value = startOffsetY + (e.clientY - dragStartY);
  clampOffsets();
}

function onPointerUp(e) {
  if (!isDragging.value) return;
  if (typeof e.currentTarget?.releasePointerCapture === 'function' && activePointerId !== null) {
    try {
      e.currentTarget.releasePointerCapture(activePointerId);
    } catch {
      // ignore
    }
  }
  isDragging.value = false;
  activePointerId = null;
}

function onWheel(e) {
  if (!hasImageMeta.value) return;
  const delta = e.deltaY < 0 ? 0.08 : -0.08;
  zoom.value = Math.max(1, Math.min(3, Number((zoom.value + delta).toFixed(2))));
}

function buildCroppedFilename(originalName, outputMime) {
  const base = (originalName || 'image').replace(/\.[^/.]+$/, '') || 'image';
  const ext = outputMime === 'image/png' ? 'png' : 'jpg';
  return `${base}-cropped.${ext}`;
}

async function applyCrop() {
  if (!props.file) return;
  if (!imgRef.value || !hasImageMeta.value) {
    emit('use-original', props.file);
    return;
  }

  exporting.value = true;
  try {
    const outW = outputDimensions.value.w;
    const outH = outputDimensions.value.h;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      emit('use-original', props.file);
      return;
    }

    const isPng = props.file.type === 'image/png';
    const outputMime = isPng ? 'image/png' : 'image/jpeg';

    if (!isPng) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const scaleFactor = outW / cropW.value;
    ctx.save();
    ctx.translate(outW / 2 + offsetX.value * scaleFactor, outH / 2 + offsetY.value * scaleFactor);
    ctx.rotate((rotation.value * Math.PI) / 180);
    const drawW = natW.value * displayScale.value * scaleFactor;
    const drawH = natH.value * displayScale.value * scaleFactor;
    ctx.drawImage(imgRef.value, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    if (typeof canvas.toBlob !== 'function') {
      emit('use-original', props.file);
      return;
    }

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, outputMime, isPng ? undefined : 0.93);
    });

    if (!blob) {
      emit('use-original', props.file);
      return;
    }

    const croppedFile = new File([blob], buildCroppedFilename(props.file.name, outputMime), {
      type: outputMime,
      lastModified: Date.now(),
    });
    emit('apply', croppedFile);
  } finally {
    exporting.value = false;
  }
}

function emitUseOriginal() {
  if (props.file) {
    emit('use-original', props.file);
  }
}

function emitCancel() {
  emit('cancel');
}

function onKeyDown(e) {
  if (e.key === 'Escape' && props.show) {
    emitCancel();
  }
}

function onResize() {
  stageSize.value = getStageSize();
  clampOffsets();
}

watch(zoom, clampOffsets);
watch(activeRatio, clampOffsets);

watch(
  () => [props.show, props.file],
  ([visible, nextFile]) => {
    if (visible && nextFile) {
      loadFile(nextFile);
    } else if (!visible) {
      revokeImageSrc();
    }
  },
  { immediate: true }
);

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('resize', onResize);
  revokeImageSrc();
});
</script>

<style scoped>
.veylo-cropper-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.78);
  backdrop-filter: blur(4px);
  z-index: 1085;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
}

.veylo-cropper-dialog {
  width: 100%;
  max-width: 480px;
  background: #0f172a;
  color: #f8fafc;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 16px;
  overflow: hidden;
  max-height: 92vh;
  display: flex;
  flex-direction: column;
}

.veylo-cropper-header {
  border-bottom: 1px solid rgba(148, 163, 184, 0.16);
}

.veylo-cropper-footer {
  border-top: 1px solid rgba(148, 163, 184, 0.16);
}

.veylo-cropper-ratio-btn {
  border: 1px solid rgba(148, 163, 184, 0.3);
  color: #e2e8f0;
  background: rgba(30, 41, 59, 0.7);
  transition: all 0.15s ease;
}

.veylo-cropper-ratio-btn:hover {
  border-color: var(--veylo-primary);
  color: #fff;
}

.veylo-cropper-ratio-btn.active {
  background: var(--veylo-primary);
  border-color: var(--veylo-primary);
  color: #fff;
}

.veylo-cropper-stage-wrap {
  overflow-y: auto;
}

.veylo-cropper-stage {
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #020617;
  border-radius: 12px;
  overflow: hidden;
}

.veylo-cropper-viewport {
  position: relative;
  overflow: hidden;
  touch-action: none;
  cursor: grab;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: #020617;
  user-select: none;
}

.veylo-cropper-viewport.is-dragging {
  cursor: grabbing;
}

.veylo-cropper-image {
  position: absolute;
  top: 50%;
  left: 50%;
  max-width: none;
  max-height: none;
  pointer-events: none;
  will-change: transform;
  transform-origin: center center;
}

.veylo-cropper-grid {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.veylo-cropper-grid .grid-v {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(255, 255, 255, 0.25);
}

.veylo-cropper-grid .grid-v-1 {
  left: 33.333%;
}

.veylo-cropper-grid .grid-v-2 {
  left: 66.666%;
}

.veylo-cropper-grid .grid-h {
  position: absolute;
  left: 0;
  right: 0;
  height: 1px;
  background: rgba(255, 255, 255, 0.25);
}

.veylo-cropper-grid .grid-h-1 {
  top: 33.333%;
}

.veylo-cropper-grid .grid-h-2 {
  top: 66.666%;
}

.veylo-cropper-circle-mask {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: 0 0 0 9999px rgba(15, 23, 42, 0.58);
  border: 2px solid rgba(255, 255, 255, 0.75);
  pointer-events: none;
}

.veylo-cropper-hint {
  color: #cbd5e1;
}

.veylo-cropper-icon {
  color: #94a3b8;
}
</style>
