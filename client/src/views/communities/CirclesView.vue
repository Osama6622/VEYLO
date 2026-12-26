<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">VEYLO Circles</h3>
        <p class="small veylo-text-muted mb-0">Separate Family, Close Friends, Work, and Hobbies without ever needing multiple accounts.</p>
      </div>
    </div>

    <div class="veylo-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-4"><input v-model="name" class="form-control form-control-sm" placeholder="Circle name (e.g. Family, Work)" /></div>
        <div class="col-md-5"><input v-model="description" class="form-control form-control-sm" placeholder="Description..." /></div>
        <div class="col-md-1"><input v-model="color" type="color" class="form-control form-control-sm form-control-color w-100" /></div>
        <div class="col-md-2"><button class="btn btn-sm veylo-btn-primary w-100" @click="createCircle">Create Circle</button></div>
      </div>
    </div>

    <div class="row g-3">
      <div v-for="c in owned" :key="c._id" class="col-md-6">
        <div class="veylo-card p-3 h-100">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <div class="d-flex align-items-center gap-2">
              <span class="rounded-circle d-inline-block" :style="{ width: '14px', height: '14px', background: c.color }"></span>
              <h5 class="fw-bold mb-0">{{ c.name }}</h5>
            </div>
            <span class="badge bg-primary-subtle text-primary rounded-pill">{{ c.membersCount }} members</span>
          </div>
          <p class="small veylo-text-muted mb-2">{{ c.description }}</p>
          <div class="d-flex flex-wrap gap-1 mb-2">
            <span v-for="m in c.members" :key="m._id" class="badge bg-secondary-subtle text-secondary rounded-pill">
              @{{ m.username }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';

const store = useStore();
const owned = ref([]);
const name = ref('');
const description = ref('');
const color = ref('#7C3AED');

async function load() {
  const { data } = await api.get('/circles');
  owned.value = data.data.owned || [];
}

async function createCircle() {
  if (!name.value.trim()) return;
  await api.post('/circles', { name: name.value, description: description.value, color: color.value });
  name.value = '';
  description.value = '';
  await load();
  store.dispatch('ui/notify', { message: 'VEYLO Circle created!', variant: 'success' });
}

onMounted(load);
</script>
