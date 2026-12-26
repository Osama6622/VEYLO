<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">VEYLO Marketplace</h3>
        <p class="small veylo-text-muted mb-0">Buy and sell safely with Human ID verified sellers.</p>
      </div>
      <button class="btn btn-sm veylo-btn-primary" @click="showCreate = !showCreate">+ New Listing</button>
    </div>

    <div v-if="showCreate" class="veylo-card p-3 mb-4">
      <div class="row g-2">
        <div class="col-md-3"><input v-model="form.title" class="form-control form-control-sm" placeholder="Product title" /></div>
        <div class="col-md-2"><input v-model="form.price" type="number" class="form-control form-control-sm" placeholder="Price (USD)" /></div>
        <div class="col-md-2"><input v-model="form.category" class="form-control form-control-sm" placeholder="Category" /></div>
        <div class="col-md-3"><input v-model="form.description" class="form-control form-control-sm" placeholder="Description" /></div>
        <div class="col-md-2"><button class="btn btn-sm veylo-btn-primary w-100" @click="createListing">Post Listing</button></div>
      </div>
    </div>

    <div class="row g-3">
      <div v-for="item in listings" :key="item._id" class="col-md-6 col-xl-4">
        <div class="veylo-card overflow-hidden h-100 d-flex flex-column">
          <img
            :src="item.images?.[0] || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600'"
            class="w-100"
            style="height: 190px; object-fit: cover"
          />
          <div class="p-3 flex-grow-1 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex justify-content-between align-items-start mb-1">
                <h6 class="fw-bold mb-0">{{ item.title }}</h6>
                <span class="fw-bold text-primary">{{ item.currency }} {{ item.price }}</span>
              </div>
              <div class="small veylo-text-muted mb-2">{{ item.category }} · {{ item.location || 'Global' }}</div>
              <p class="small mb-2">{{ item.description }}</p>
            </div>
            <div class="d-flex justify-content-between align-items-center pt-2 border-top small">
              <span>{{ item.seller?.fullName }} <i v-if="item.verifiedSeller" class="bi bi-patch-check-fill text-primary"></i></span>
              <router-link :to="`/profile/${item.seller?.username}`" class="btn btn-sm veylo-btn-ghost py-0">Contact</router-link>
            </div>
          </div>
        </div>
      </div>
    </div>
  </AppShell>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';

const listings = ref([]);
const showCreate = ref(false);
const form = reactive({ title: '', price: 25, category: 'Electronics', description: '' });

async function load() {
  const { data } = await api.get('/commerce/marketplace');
  listings.value = data.data || [];
}

async function createListing() {
  if (!form.title || !form.description) return;
  await api.post('/commerce/marketplace', form);
  form.title = '';
  form.description = '';
  showCreate.value = false;
  await load();
}

onMounted(load);
</script>
