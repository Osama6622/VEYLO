<template>
  <span>
    <template v-for="(seg, idx) in segments" :key="idx">
      <router-link
        v-if="seg.type === 'hashtag'"
        :to="{ path: '/search', query: { q: seg.raw, type: 'posts' } }"
        class="veylo-rich-link"
        @click.stop
      >
        {{ seg.raw }}
      </router-link>
      <router-link
        v-else-if="seg.type === 'mention'"
        :to="`/profile/${seg.value}`"
        class="veylo-rich-link"
        @click.stop
      >
        {{ seg.raw }}
      </router-link>
      <template v-else>{{ seg.value }}</template>
    </template>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { parseRichTextSegments } from '@/helpers/richText';

const props = defineProps({
  text: { type: String, default: '' },
});

const segments = computed(() => parseRichTextSegments(props.text));
</script>

<style scoped>
.veylo-rich-link {
  color: var(--veylo-primary);
  text-decoration: none;
  font-weight: 500;
}
[data-theme='dark'] .veylo-rich-link {
  color: #a5b4fc;
}
.veylo-rich-link:hover {
  text-decoration: underline;
}
</style>
