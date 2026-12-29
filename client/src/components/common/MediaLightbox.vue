<template>
  <Teleport to="body">
    <div
      v-if="show && currentImage"
      class="veylo-lightbox position-fixed top-0 start-0 w-100 h-100 d-flex flex-column align-items-center justify-content-center p-3"
      role="dialog"
      aria-modal="true"
      @click.self="$emit('close')"
    >
      <!-- Top Controls -->
      <div class="veylo-lightbox-toolbar d-flex align-items-center justify-content-between w-100 px-2 pb-2" style="max-width: 1100px">
        <span class="text-white small fw-semibold">
          {{ activeIndex + 1 }} / {{ images.length }}
        </span>
        <div class="d-flex align-items-center gap-2">
          <button
            type="button"
            class="btn btn-sm btn-outline-light rounded-pill px-3"
            :aria-label="t('post.zoomToggle')"
            @click="zoomed = !zoomed"
          >
            <i :class="zoomed ? 'bi bi-zoom-out' : 'bi bi-zoom-in'"></i>
          </button>
          <button
            type="button"
            class="btn btn-sm btn-outline-light rounded-pill px-3"
            :aria-label="t('post.closeLightbox')"
            @click="$emit('close')"
          >
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      </div>

      <!-- Stage -->
      <div class="position-relative d-flex align-items-center justify-content-center flex-grow-1 w-100 overflow-auto" @click.self="$emit('close')">
        <button
          v-if="images.length > 1"
          type="button"
          class="btn btn-dark bg-opacity-75 rounded-circle position-absolute start-0 ms-2 veylo-lightbox-nav"
          aria-label="Previous image"
          @click.stop="prev"
        >
          <i class="bi bi-chevron-left"></i>
        </button>

        <img
          :src="currentImage.url"
          :alt="currentImage.alt || t('post.attachmentAlt')"
          class="rounded-3 veylo-lightbox-img"
          :class="{ zoomed }"
          @click.stop="zoomed = !zoomed"
        />

        <button
          v-if="images.length > 1"
          type="button"
          class="btn btn-dark bg-opacity-75 rounded-circle position-absolute end-0 me-2 veylo-lightbox-nav"
          aria-label="Next image"
          @click.stop="next"
        >
          <i class="bi bi-chevron-right"></i>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useI18n } from '@/composables/useI18n';

const props = defineProps({
  show: { type: Boolean, default: false },
  images: { type: Array, default: () => [] },
  startIndex: { type: Number, default: 0 },
});
const emit = defineEmits(['close']);

const { t } = useI18n();
const activeIndex = ref(props.startIndex || 0);
const zoomed = ref(false);

const currentImage = computed(() => props.images[activeIndex.value] || null);

watch(
  () => [props.show, props.startIndex],
  ([visible, idx]) => {
    if (visible) {
      activeIndex.value = Math.min(Math.max(idx || 0, 0), Math.max(props.images.length - 1, 0));
      zoomed.value = false;
    }
  }
);

function next() {
  if (props.images.length <= 1) return;
  activeIndex.value = (activeIndex.value + 1) % props.images.length;
  zoomed.value = false;
}

function prev() {
  if (props.images.length <= 1) return;
  activeIndex.value = (activeIndex.value - 1 + props.images.length) % props.images.length;
  zoomed.value = false;
}

function onKeydown(e) {
  if (!props.show) return;
  if (e.key === 'Escape') emit('close');
  else if (e.key === 'ArrowRight') next();
  else if (e.key === 'ArrowLeft') prev();
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onUnmounted(() => window.removeEventListener('keydown', onKeydown));
</script>

<style scoped>
.veylo-lightbox {
  background: rgba(9, 13, 22, 0.9);
  backdrop-filter: blur(6px);
  z-index: 1120;
}
.veylo-lightbox-img {
  max-width: 92vw;
  max-height: 82vh;
  object-fit: contain;
  cursor: zoom-in;
  transition: transform 0.2s ease;
}
.veylo-lightbox-img.zoomed {
  transform: scale(1.75);
  cursor: zoom-out;
}
.veylo-lightbox-nav {
  width: 42px;
  height: 42px;
  z-index: 2;
}
</style>
