<template>
  <AppShell>
    <div class="veylo-card p-4" style="max-width: 760px">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <div>
          <span class="veylo-badge-human mb-2"><i class="bi bi-heart-pulse"></i> {{ t('wellbeing.badge') }}</span>
          <h3 class="fw-bold mb-0">{{ t('wellbeing.title') }}</h3>
        </div>
        <div class="text-end">
          <div class="small veylo-text-muted">{{ t('wellbeing.todaysUsage') }}</div>
          <div class="fs-3 fw-bold text-primary">{{ t('wellbeing.minutesShort', { count: form.dailyUsageMinutes }) }}</div>
        </div>
      </div>

      <div class="row g-3 mt-2">
        <div class="col-md-6">
          <label class="form-label small fw-semibold">{{ t('wellbeing.dailyLimitLabel') }}</label>
          <input v-model.number="form.dailyLimitMinutes" type="number" min="0" class="form-control" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">{{ t('wellbeing.breakReminderLabel') }}</label>
          <input v-model.number="form.breakReminderMinutes" type="number" min="0" class="form-control" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">{{ t('wellbeing.quietStartLabel') }}</label>
          <input v-model="form.quietHoursStart" type="time" class="form-control" />
        </div>
        <div class="col-md-6">
          <label class="form-label small fw-semibold">{{ t('wellbeing.quietEndLabel') }}</label>
          <input v-model="form.quietHoursEnd" type="time" class="form-control" />
        </div>

        <div class="col-12 mt-3 d-flex flex-column gap-2">
          <div class="form-check form-switch">
            <input id="qh" v-model="form.quietHoursEnabled" type="checkbox" class="form-check-input" />
            <label for="qh" class="form-check-label">{{ t('wellbeing.quietSwitch') }}</label>
          </div>
          <div class="form-check form-switch">
            <input id="hideCnt" v-model="form.hideEngagementCounters" type="checkbox" class="form-check-input" />
            <label for="hideCnt" class="form-check-label">{{ t('wellbeing.hideCountersSwitch') }}</label>
          </div>
          <div class="form-check form-switch">
            <input id="noInf" v-model="form.disableInfiniteScroll" type="checkbox" class="form-check-input" />
            <label for="noInf" class="form-check-label">{{ t('wellbeing.disableInfiniteSwitch') }}</label>
          </div>
          <div class="form-check form-switch">
            <input id="chronoWb" v-model="chronologicalOnly" type="checkbox" class="form-check-input" />
            <label for="chronoWb" class="form-check-label">{{ t('wellbeing.chronoSwitch') }}</label>
          </div>
        </div>
      </div>

      <button class="btn veylo-btn-primary mt-4 px-4" @click="save">{{ t('wellbeing.saveBtn') }}</button>
    </div>
  </AppShell>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import AppShell from '@/components/layout/AppShell.vue';
import { useI18n } from '@/composables/useI18n';

const store = useStore();
const { t } = useI18n();
const chronologicalOnly = ref(false);
const form = reactive({
  dailyLimitMinutes: 0,
  breakReminderMinutes: 30,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  hideEngagementCounters: false,
  disableInfiniteScroll: false,
  dailyUsageMinutes: 0,
});

onMounted(async () => {
  const { data } = await api.get('/wellbeing');
  Object.assign(form, data.data.wellbeing);
  chronologicalOnly.value = Boolean(data.data.feedRules?.chronologicalOnly);
});

async function save() {
  await api.patch('/wellbeing', { wellbeing: form, chronologicalOnly: chronologicalOnly.value });
  await store.dispatch('auth/fetchMe');
  store.dispatch('ui/notify', { message: t('wellbeing.savedToast'), variant: 'success' });
}
</script>
