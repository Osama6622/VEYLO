<template>
  <AppShell>
    <div class="d-flex justify-content-between align-items-center mb-4">
      <div>
        <h3 class="fw-bold mb-1">VEYLO Knowledge Rooms</h3>
        <p class="small veylo-text-muted mb-0">Source-backed Q&A, community guides & Contribution Reputation.</p>
      </div>
    </div>

    <div class="row g-4">
      <div class="col-md-4">
        <div class="veylo-card p-3 mb-3">
          <h6 class="fw-bold mb-2">Rooms</h6>
          <button
            v-for="r in rooms"
            :key="r._id"
            class="btn w-100 text-start mb-2 p-2 rounded-3"
            :style="{ background: activeRoom?._id === r._id ? 'var(--veylo-surface-2)' : 'transparent', color: 'var(--veylo-text)' }"
            @click="selectRoom(r)"
          >
            <div class="fw-semibold">{{ r.title }}</div>
            <div class="small veylo-text-muted">{{ r.topic }} · {{ r.contributionsCount }} entries</div>
          </button>
        </div>
      </div>

      <div class="col-md-8" v-if="activeRoom">
        <div class="veylo-card p-3 mb-3">
          <h5 class="fw-bold mb-1">{{ activeRoom.title }}</h5>
          <p class="small veylo-text-muted mb-3">{{ activeRoom.description }}</p>
          <div class="row g-2">
            <div class="col-md-3">
              <select v-model="draft.kind" class="form-select form-select-sm">
                <option value="question">Question</option>
                <option value="answer">Answer</option>
                <option value="guide">Guide</option>
              </select>
            </div>
            <div class="col-md-9"><input v-model="draft.title" class="form-control form-control-sm" placeholder="Headline..." /></div>
            <div class="col-12"><textarea v-model="draft.content" rows="2" class="form-control form-control-sm" placeholder="Share a source-backed question, answer, or guide..."></textarea></div>
            <div class="col-md-9"><input v-model="draft.sourceUrl" class="form-control form-control-sm" placeholder="Reference source URL (optional, earns +reputation)" /></div>
            <div class="col-md-3"><button class="btn btn-sm veylo-btn-primary w-100" @click="submitEntry">Contribute</button></div>
          </div>
        </div>

        <div v-for="c in contributions" :key="c._id" class="veylo-card p-3 mb-3">
          <div class="d-flex justify-content-between align-items-start mb-1">
            <div>
              <span class="badge bg-primary-subtle text-primary text-uppercase me-2">{{ c.kind }}</span>
              <span v-if="c.isAcceptedAnswer" class="badge bg-success me-2">✓ Accepted Answer</span>
              <strong>{{ c.title }}</strong>
            </div>
            <button class="btn btn-sm veylo-btn-ghost" @click="upvote(c)">
              <i class="bi bi-arrow-up-circle"></i> {{ c.votesCount }}
            </button>
          </div>
          <p class="small mb-2">{{ c.content }}</p>
          <div class="small veylo-text-muted d-flex justify-content-between">
            <span>By {{ c.author?.fullName }} (Rep: {{ c.author?.reputation?.score || 0 }})</span>
            <button v-if="!c.isAcceptedAnswer && c.kind === 'answer'" class="btn btn-link btn-sm p-0" @click="accept(c)">
              Mark Accepted
            </button>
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

const rooms = ref([]);
const activeRoom = ref(null);
const contributions = ref([]);
const draft = reactive({ kind: 'answer', title: '', content: '', sourceUrl: '' });

async function selectRoom(r) {
  activeRoom.value = r;
  const { data } = await api.get(`/knowledge/${r._id}/contributions`);
  contributions.value = data.data.contributions || [];
}

async function submitEntry() {
  if (!draft.content.trim() || !activeRoom.value) return;
  const { data } = await api.post(`/knowledge/${activeRoom.value._id}/contributions`, {
    kind: draft.kind,
    title: draft.title,
    content: draft.content,
    sources: draft.sourceUrl.trim() ? [{ title: 'Source', url: draft.sourceUrl.trim() }] : [],
  });
  contributions.value.unshift(data.data);
  draft.title = '';
  draft.content = '';
  draft.sourceUrl = '';
}

async function upvote(c) {
  const { data } = await api.post(`/knowledge/contributions/${c._id}/vote`);
  c.votesCount = data.data.votesCount;
}

async function accept(c) {
  await api.post(`/knowledge/contributions/${c._id}/accept`);
  c.isAcceptedAnswer = true;
}

onMounted(async () => {
  const { data } = await api.get('/knowledge');
  rooms.value = data.data || [];
  if (rooms.value.length > 0) await selectRoom(rooms.value[0]);
});
</script>
