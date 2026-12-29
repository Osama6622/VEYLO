<template>
  <div ref="rootRef" class="position-relative d-inline-flex">
    <button
      type="button"
      :class="buttonClass"
      :title="title || t('emoji.addEmoji')"
      :aria-label="title || t('emoji.addEmoji')"
      @click.stop="toggleOpen"
    >
      <i class="bi bi-emoji-smile"></i>
    </button>

    <div
      v-if="open"
      class="veylo-emoji-popover veylo-card shadow border p-2"
      :class="[
        placement === 'top' ? 'pos-top' : 'pos-bottom',
        align === 'end' ? 'align-end' : 'align-start',
      ]"
      role="dialog"
      :aria-label="t('emoji.addEmoji')"
      @click.stop
    >
      <!-- Search input -->
      <input
        v-model="query"
        type="search"
        class="form-control form-control-sm mb-2"
        :placeholder="t('emoji.searchPlaceholder')"
        @keydown.esc.stop="open = false"
      />

      <!-- Category tabs (hidden when searching) -->
      <div v-if="!query.trim()" class="d-flex align-items-center justify-content-between gap-1 mb-2 pb-1 border-bottom" style="border-color: var(--veylo-border) !important">
        <button
          v-if="recent.length > 0"
          type="button"
          class="btn btn-sm p-1 border-0 rounded-2 veylo-emoji-tab"
          :class="{ active: activeCategory === 'recent' }"
          :title="t('emoji.categories.recent')"
          @click="activeCategory = 'recent'"
        >
          🕒
        </button>
        <button
          v-for="cat in EMOJI_CATEGORIES"
          :key="cat.id"
          type="button"
          class="btn btn-sm p-1 border-0 rounded-2 veylo-emoji-tab"
          :class="{ active: activeCategory === cat.id }"
          :title="t(`emoji.categories.${cat.id}`)"
          @click="activeCategory = cat.id"
        >
          {{ cat.icon }}
        </button>
      </div>

      <!-- Grid -->
      <div v-if="displayedEmojis.length > 0" class="veylo-emoji-grid">
        <button
          v-for="char in displayedEmojis"
          :key="char"
          type="button"
          class="btn btn-sm p-0 border-0 rounded-2 veylo-emoji-cell"
          :data-emoji="char"
          @click="pickEmoji(char)"
        >
          {{ char }}
        </button>
      </div>
      <div v-else class="small veylo-text-muted text-center py-3">
        {{ t('emoji.noMatches') }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { EMOJI_CATEGORIES, getRecentEmojis, pushRecentEmoji } from '@/helpers/emoji';
import { useI18n } from '@/composables/useI18n';

defineProps({
  placement: { type: String, default: 'bottom' },
  align: { type: String, default: 'start' },
  buttonClass: { type: String, default: 'btn btn-sm veylo-btn-ghost' },
  title: { type: String, default: '' },
});

const emit = defineEmits(['select']);
const { t } = useI18n();

const rootRef = ref(null);
const open = ref(false);
const query = ref('');
const recent = ref(getRecentEmojis());
const activeCategory = ref(recent.value.length > 0 ? 'recent' : 'smileys');

const displayedEmojis = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (q) {
    const out = [];
    for (const cat of EMOJI_CATEGORIES) {
      for (const item of cat.items) {
        if (item.keywords.toLowerCase().includes(q) || item.char.includes(q)) {
          if (!out.includes(item.char)) out.push(item.char);
        }
      }
    }
    return out;
  }

  if (activeCategory.value === 'recent') {
    return recent.value;
  }
  const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory.value) || EMOJI_CATEGORIES[0];
  return cat.items.map((i) => i.char);
});

function toggleOpen() {
  open.value = !open.value;
  if (open.value) {
    recent.value = getRecentEmojis();
  }
}

function pickEmoji(char) {
  recent.value = pushRecentEmoji(char);
  emit('select', char);
}

function onDocClick(e) {
  if (open.value && rootRef.value && !rootRef.value.contains(e.target)) {
    open.value = false;
  }
}

function onDocKeydown(e) {
  if (open.value && e.key === 'Escape') {
    open.value = false;
  }
}

onMounted(() => {
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKeydown);
});

onUnmounted(() => {
  document.removeEventListener('click', onDocClick);
  document.removeEventListener('keydown', onDocKeydown);
});
</script>

<style scoped>
.veylo-emoji-popover {
  position: absolute;
  width: 288px;
  max-width: calc(100vw - 24px);
  z-index: 1150;
}
.veylo-emoji-popover.pos-bottom {
  top: 100%;
  margin-top: 6px;
}
.veylo-emoji-popover.pos-top {
  bottom: 100%;
  margin-bottom: 6px;
}
.veylo-emoji-popover.align-start {
  inset-inline-start: 0;
}
.veylo-emoji-popover.align-end {
  inset-inline-end: 0;
}
.veylo-emoji-tab {
  background: transparent;
  font-size: 1rem;
  line-height: 1;
}
.veylo-emoji-tab.active,
.veylo-emoji-tab:hover {
  background: rgba(79, 70, 229, 0.14);
}
.veylo-emoji-grid {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 2px;
  max-height: 190px;
  overflow-y: auto;
}
.veylo-emoji-cell {
  width: 32px;
  height: 32px;
  font-size: 1.2rem;
  background: transparent;
  transition: transform 0.12s ease, background 0.12s ease;
}
.veylo-emoji-cell:hover {
  background: var(--veylo-surface-2);
  transform: scale(1.18);
}
</style>
