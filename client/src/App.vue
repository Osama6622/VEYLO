<template>
  <router-view />
</template>

<script setup>
import { onMounted } from 'vue';
import { useStore } from 'vuex';

const store = useStore();
onMounted(() => {
  store.dispatch('ui/initUI');
  store.dispatch('auth/fetchMe');
});
</script>
