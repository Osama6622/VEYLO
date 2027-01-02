<template>
  <Teleport to="body">
    <div
      v-if="show"
      class="veylo-tip-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      role="dialog"
      aria-modal="true"
      :aria-label="t('commerce.tipModalTitle', { name: creator?.fullName || '' })"
      @mousedown.self="$emit('close')"
    >
      <div class="veylo-card p-4 shadow-lg w-100" style="max-width: 440px">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <div class="d-flex align-items-center gap-2">
            <i class="bi bi-cash-coin text-primary fs-5"></i>
            <h5 class="fw-bold mb-0">{{ t('commerce.tipModalTitle', { name: creator?.fullName || '' }) }}</h5>
          </div>
          <button
            type="button"
            class="btn-close"
            :aria-label="t('common.close')"
            @click="$emit('close')"
          ></button>
        </div>

        <p class="small veylo-text-muted mb-3">{{ t('commerce.tipModalSubtitle') }}</p>

        <!-- Quick Amount Chips -->
        <div class="d-flex flex-wrap gap-2 mb-3">
          <button
            v-for="preset in PRESET_AMOUNTS"
            :key="preset"
            type="button"
            class="btn btn-sm rounded-pill px-3"
            :class="Number(amount) === preset ? 'veylo-btn-primary' : 'veylo-btn-ghost'"
            @click="amount = preset"
          >
            {{ currency }} {{ preset }}
          </button>
        </div>

        <form @submit.prevent="submitTip">
          <div class="row g-2 mb-3">
            <div class="col-7">
              <label for="tipAmountInput" class="form-label small fw-semibold">{{ t('commerce.tipAmountLabel') }}</label>
              <input
                id="tipAmountInput"
                v-model.number="amount"
                type="number"
                min="1"
                max="500"
                step="0.5"
                class="form-control"
                required
              />
            </div>
            <div class="col-5">
              <label for="tipCurrencySelect" class="form-label small fw-semibold">{{ t('commerce.currencyLabel') }}</label>
              <select id="tipCurrencySelect" v-model="currency" class="form-select">
                <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
              </select>
            </div>
          </div>

          <div class="mb-3">
            <label for="tipMessageInput" class="form-label small fw-semibold">{{ t('commerce.tipMessageLabel') }}</label>
            <input
              id="tipMessageInput"
              v-model="message"
              type="text"
              maxlength="240"
              class="form-control"
              :placeholder="t('commerce.tipMessagePlaceholder')"
            />
          </div>

          <!-- Transparent Revenue Split Disclosure -->
          <div class="p-3 rounded-3 small mb-3" style="background: var(--veylo-surface-2)">
            <div class="d-flex justify-content-between mb-1">
              <span class="veylo-text-muted">{{ t('commerce.creatorReceives') }} (90%)</span>
              <strong class="text-success">{{ currency }} {{ creatorNet.toFixed(2) }}</strong>
            </div>
            <div class="d-flex justify-content-between">
              <span class="veylo-text-muted">{{ t('commerce.platformFee') }} (10%)</span>
              <span>{{ currency }} {{ platformFee.toFixed(2) }}</span>
            </div>
          </div>

          <div class="d-flex justify-content-end gap-2">
            <button type="button" class="btn btn-sm veylo-btn-ghost px-3" @click="$emit('close')">
              {{ t('common.cancel') }}
            </button>
            <button type="submit" class="btn btn-sm veylo-btn-primary px-4" :disabled="submitting">
              {{ submitting ? t('common.loading') : t('commerce.sendTipBtn', { amount: `${currency} ${Number(amount || 0).toFixed(2)}` }) }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import api from '@/services/api';
import { useI18n } from '@/composables/useI18n';

const PRESET_AMOUNTS = [2, 5, 10, 25];
const CURRENCIES = ['USD', 'SAR', 'AED', 'EGP', 'EUR', 'GBP'];

const props = defineProps({
  show: { type: Boolean, required: true },
  creator: { type: Object, default: null },
});
const emit = defineEmits(['close', 'sent']);

const store = useStore();
const { t } = useI18n();

const amount = ref(5);
const currency = ref('USD');
const message = ref('');
const submitting = ref(false);

const platformFee = computed(() => Number((Number(amount.value || 0) * 0.1).toFixed(2)));
const creatorNet = computed(() => Math.max(0, Number((Number(amount.value || 0) - platformFee.value).toFixed(2))));

async function submitTip() {
  if (!props.creator?._id || submitting.value) return;
  submitting.value = true;
  try {
    const { data } = await api.post(`/commerce/creators/${props.creator._id}/tip`, {
      amount: Number(amount.value),
      currency: currency.value,
      message: message.value.trim(),
    });
    const checkoutUrl = data?.data?.checkout?.checkoutUrl;
    if (checkoutUrl && typeof window !== 'undefined') {
      window.location.href = checkoutUrl;
      return;
    }
    store.dispatch('ui/notify', {
      message: t('commerce.tipSentToast', { name: props.creator.fullName }),
      variant: 'success',
    });
    message.value = '';
    emit('sent', data?.data);
    emit('close');
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || t('commerce.tipFailedToast'),
      variant: 'danger',
    });
  } finally {
    submitting.value = false;
  }
}

function onKeyDown(e) {
  if (e.key === 'Escape' && props.show) emit('close');
}

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<style scoped>
.veylo-tip-backdrop {
  background: rgba(15, 23, 42, 0.65);
  backdrop-filter: blur(4px);
  z-index: 1080;
}
</style>
