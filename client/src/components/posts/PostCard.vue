<template>
  <article v-if="!isDeletedLocal" class="veylo-card p-3 mb-3">
    <!-- Header -->
    <div class="d-flex justify-content-between align-items-start mb-2">
      <div class="d-flex align-items-center gap-2">
        <router-link :to="`/profile/${post.author?.username}`">
          <img
            :src="post.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${post.author?.username}`"
            class="veylo-avatar"
            :class="{ 'veylo-avatar-verified': post.author?.isVerifiedHuman }"
            :alt="post.author?.fullName"
          />
        </router-link>
        <div>
          <div class="d-flex align-items-center flex-wrap gap-1">
            <router-link
              :to="`/profile/${post.author?.username}`"
              class="fw-bold text-decoration-none"
              style="color: var(--veylo-text)"
            >
              {{ post.author?.fullName }}
            </router-link>
            <HumanIdBadge :verified="post.author?.isVerifiedHuman" compact />
            <ReputationBadge :reputation="post.author?.reputation" compact />
            <span v-if="post.circle" class="badge rounded-pill" :style="{ background: post.circle.color || '#7C3AED' }">
              ⭕ {{ post.circle.name }}
            </span>
            <span v-if="post.isSponsored" class="badge bg-secondary-subtle text-secondary rounded-pill">
              {{ post.sponsorLabel || t('common.sponsored') }}
            </span>
          </div>
          <div class="small veylo-text-muted d-flex align-items-center flex-wrap gap-1">
            <span>@{{ post.author?.username }} ·</span>
            <router-link :to="`/posts/${post._id}`" class="veylo-text-muted text-decoration-none">
              {{ formatTime(post.createdAt) }}
            </router-link>
            <button
              v-if="localIsEdited"
              type="button"
              class="btn btn-link btn-sm p-0 veylo-text-muted text-decoration-underline"
              style="font-size: inherit"
              :title="t('post.viewEditHistory')"
              @click="showHistoryModal = true"
            >
              · {{ t('common.edited') }}
            </button>
          </div>
        </div>
      </div>

      <div class="d-flex align-items-center gap-1">
        <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="toggleWhy" :title="t('feed.whyRecommended')">
          <i class="bi bi-info-circle"></i>
        </button>
        <button class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="translatePost" :title="t('feed.translate')">
          <i class="bi bi-translate"></i>
        </button>
        <button v-if="isMine" class="btn btn-sm veylo-btn-ghost py-0 px-2" @click="openEditModal" :title="t('common.edit')">
          <i class="bi bi-pencil"></i>
        </button>
        <button v-if="isMine" class="btn btn-sm veylo-btn-ghost py-0 px-2 text-danger" @click="showDeleteConfirm = true" :title="t('common.delete')">
          <i class="bi bi-trash"></i>
        </button>
      </div>
    </div>

    <!-- Why Recommended Banner (My Feed, My Rules) -->
    <div v-if="whyReasons.length" class="alert alert-info py-2 px-3 small mb-2">
      <div class="fw-semibold mb-1"><i class="bi bi-sliders me-1"></i> {{ t('post.whySeeingTitle') }}</div>
      <ul class="mb-0 ps-3">
        <li v-for="(r, i) in whyReasons" :key="i">{{ r }}</li>
      </ul>
    </div>

    <!-- Article Title -->
    <h5 v-if="localArticleTitle" class="fw-bold mb-2">{{ localArticleTitle }}</h5>

    <!-- Body Content -->
    <p class="mb-2" style="white-space: pre-wrap; line-height: 1.55">
      <RichText :text="displayedText" />
    </p>

    <!-- Universal Language indicator (never overwrites original) -->
    <div v-if="translatedText" class="small veylo-text-muted mb-2 d-flex flex-wrap align-items-center gap-2">
      <span><i class="bi bi-translate text-primary"></i> {{ t('post.universalTranslation') }}</span>
      <button class="btn btn-link btn-sm p-0" @click="showTranslated = !showTranslated">
        {{ showTranslated ? t('feed.showOriginal') : t('post.showTranslation') }}
      </button>
      <span v-if="!translationFeedbackSent" class="d-inline-flex align-items-center gap-1 ms-auto">
        <button
          type="button"
          class="btn btn-sm py-0 px-1 veylo-btn-ghost"
          :title="t('post.translationHelpful')"
          @click="sendTranslationFeedback('helpful')"
        >
          👍
        </button>
        <button
          type="button"
          class="btn btn-sm py-0 px-1 veylo-btn-ghost"
          :title="t('post.translationNeedsWork')"
          @click="sendTranslationFeedback('needs_improvement')"
        >
          👎
        </button>
      </span>
      <span v-else class="badge bg-success-subtle text-success rounded-pill ms-auto">
        {{ t('post.translationFeedbackThanks') }}
      </span>
    </div>

    <!-- Media Gallery / Swipeable Carousel -->
    <div v-if="post.media && post.media.length" class="mb-2">
      <!-- Multi-Image Swipeable Carousel -->
      <div
        v-if="imageMedia.length >= 2"
        class="veylo-carousel position-relative rounded-3 overflow-hidden mb-2"
        @touchstart.passive="onCarouselTouchStart"
        @touchend.passive="onCarouselTouchEnd"
      >
        <div class="veylo-post-media-frame">
          <img
            :src="imageMedia[activeSlide].url"
            class="veylo-post-media-img"
            loading="lazy"
            :alt="t('post.attachmentAlt')"
            :title="t('post.openLightbox')"
            @click="openLightbox(imageMedia[activeSlide].url)"
          />
        </div>

        <span class="veylo-carousel-counter badge rounded-pill bg-dark bg-opacity-75 text-white">
          {{ activeSlide + 1 }} / {{ imageMedia.length }}
        </span>

        <button
          type="button"
          class="veylo-carousel-btn veylo-carousel-prev btn btn-sm btn-dark bg-opacity-75 text-white rounded-circle"
          :aria-label="t('post.prevSlide')"
          :disabled="activeSlide === 0"
          @click.stop="prevSlide"
        >
          <i :class="lang === 'ar' ? 'bi bi-chevron-right' : 'bi bi-chevron-left'"></i>
        </button>

        <button
          type="button"
          class="veylo-carousel-btn veylo-carousel-next btn btn-sm btn-dark bg-opacity-75 text-white rounded-circle"
          :aria-label="t('post.nextSlide')"
          :disabled="activeSlide === imageMedia.length - 1"
          @click.stop="nextSlide"
        >
          <i :class="lang === 'ar' ? 'bi bi-chevron-left' : 'bi bi-chevron-right'"></i>
        </button>

        <div class="veylo-carousel-dots d-flex align-items-center justify-content-center gap-1">
          <button
            v-for="(m, idx) in imageMedia"
            :key="m._id || idx"
            type="button"
            class="veylo-carousel-dot border-0 p-0 rounded-circle"
            :class="{ active: activeSlide === idx }"
            :aria-label="t('post.goToSlide', { n: idx + 1 })"
            @click.stop="activeSlide = idx"
          ></button>
        </div>
      </div>

      <!-- Single Image / Video / Audio Attachments -->
      <div class="row g-2" v-if="nonCarouselMedia.length">
        <div v-for="m in nonCarouselMedia" :key="m._id" class="col-12">
          <div
            v-if="m.kind === 'image'"
            class="veylo-post-media-frame"
          >
            <img
              :src="m.url"
              class="veylo-post-media-img"
              loading="lazy"
              :alt="t('post.attachmentAlt')"
              :title="t('post.openLightbox')"
              @click="openLightbox(m.url)"
            />
          </div>
          <video v-else-if="m.kind === 'video'" :src="m.url" controls class="w-100 rounded-3" style="max-height: 420px"></video>
          <div
            v-else-if="m.kind === 'audio'"
            class="p-3 rounded-3 d-flex align-items-center gap-3"
            style="background: var(--veylo-surface-2)"
          >
            <div
              class="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 text-white"
              style="width: 40px; height: 40px; background: var(--veylo-gradient)"
            >
              <i class="bi bi-mic-fill"></i>
            </div>
            <div class="flex-grow-1 min-w-0">
              <div class="small fw-semibold mb-1">{{ t('post.voicePostLabel') }}</div>
              <audio :src="m.url" controls class="w-100" style="height: 32px"></audio>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Rich OpenGraph Link Preview Card -->
    <a
      v-if="post.linkPreview?.url"
      :href="post.linkPreview.url"
      target="_blank"
      rel="noopener noreferrer"
      class="veylo-link-preview d-flex align-items-stretch text-decoration-none rounded-3 overflow-hidden border mb-2"
      style="border-color: var(--veylo-border) !important; background: var(--veylo-surface-2); color: var(--veylo-text)"
    >
      <img
        v-if="post.linkPreview.image"
        :src="post.linkPreview.image"
        class="flex-shrink-0"
        style="width: 112px; object-fit: cover"
        loading="lazy"
        :alt="post.linkPreview.title || post.linkPreview.url"
      />
      <div class="p-2 px-3 flex-grow-1 min-w-0">
        <div class="small veylo-text-muted text-truncate">
          <i class="bi bi-link-45deg me-1"></i>{{ linkDomain(post.linkPreview.url) }}
        </div>
        <div class="fw-semibold small text-truncate">{{ post.linkPreview.title || post.linkPreview.url }}</div>
        <div v-if="post.linkPreview.description" class="small veylo-text-muted text-truncate">
          {{ post.linkPreview.description }}
        </div>
      </div>
    </a>

    <!-- Poll -->
    <div v-if="post.poll && post.poll.options?.length" class="p-3 rounded-3 mb-2" style="background: var(--veylo-surface-2)">
      <div class="fw-semibold mb-2">{{ post.poll.question }}</div>
      <div class="d-flex flex-column gap-2">
        <button
          v-for="opt in post.poll.options"
          :key="opt.id"
          type="button"
          class="btn btn-sm text-start d-flex justify-content-between align-items-center border"
          style="background: var(--veylo-surface); color: var(--veylo-text)"
          @click="votePoll(opt.id)"
        >
          <span>{{ opt.text }}</span>
          <span class="badge bg-primary-subtle text-primary">{{ t('common.votes', { count: opt.votesCount }) }}</span>
        </button>
      </div>
    </div>

    <!-- Context Before Sharing Notes -->
    <div v-if="post.contextNotes && post.contextNotes.length" class="veylo-context-box mb-2">
      <div class="fw-semibold mb-1"><i class="bi bi-journal-check text-warning me-1"></i> {{ t('post.contextTitle') }}</div>
      <div v-for="note in post.contextNotes" :key="note._id" class="mb-1">
        <div>{{ note.summary }}</div>
        <div v-if="note.sources?.length" class="small mt-1">
          {{ t('post.sources') }}
          <a v-for="(src, idx) in note.sources" :key="idx" :href="src" target="_blank" rel="noopener" class="me-2">
            [{{ idx + 1 }}]
          </a>
        </div>
      </div>
    </div>

    <!-- Action Bar -->
    <div class="d-flex flex-wrap align-items-center justify-content-between pt-2 border-top gap-2" style="border-color: var(--veylo-border) !important">
      <div class="d-flex align-items-center gap-2">
        <!-- 5-Reaction Hover Picker -->
        <div
          class="veylo-reaction-anchor position-relative d-inline-flex align-items-center"
          @mouseenter="openReactionPicker"
          @mouseleave="scheduleCloseReactionPicker"
          @focusin="openReactionPicker"
          @focusout="scheduleCloseReactionPicker"
        >
          <button
            type="button"
            class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1"
            :class="{ 'text-primary border-primary': Boolean(viewerReaction) }"
            :aria-label="t('post.chooseReaction')"
            @click="setReaction(viewerReaction || 'like')"
          >
            <i :class="activeReactionMeta.iconClass"></i>
            <span v-if="viewerReaction" class="small">{{ t(activeReactionMeta.labelKey) }}</span>
            <span v-if="!hideCounters">{{ likesCount }}</span>
          </button>

          <div
            v-if="showReactionPicker"
            class="veylo-reaction-popover"
            @mouseenter="openReactionPicker"
            @mouseleave="scheduleCloseReactionPicker"
          >
            <div class="veylo-reaction-picker veylo-card px-2 py-1 d-flex align-items-center gap-1 shadow">
              <button
                v-for="r in REACTION_TYPES"
                :key="r.id"
                type="button"
                class="btn btn-sm border-0 p-1 px-2 rounded-pill veylo-reaction-option d-inline-flex align-items-center justify-content-center"
                :class="{ 'bg-primary-subtle': viewerReaction === r.id }"
                :title="t(r.labelKey)"
                :aria-label="t(r.labelKey)"
                :data-reaction="r.id"
                @click.stop="setReaction(r.id)"
              >
                <i :class="reactionIconClass(r.id)"></i>
              </button>
            </div>
          </div>
        </div>

        <button class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1" @click="toggleComments">
          <i class="bi bi-chat"></i>
          <span v-if="!hideCounters">{{ commentsCount }}</span>
        </button>

        <button class="btn btn-sm veylo-btn-ghost d-inline-flex align-items-center gap-1" @click="repost">
          <i class="bi bi-repeat"></i>
          <span v-if="!hideCounters">{{ post.stats?.repostsCount || 0 }}</span>
        </button>

        <button
          class="btn btn-sm veylo-btn-ghost"
          :class="{ 'text-primary border-primary': bookmarked }"
          @click="toggleBookmark"
          :title="t('post.bookmark')"
          :aria-label="t('post.bookmark')"
        >
          <i :class="bookmarked ? 'bi bi-bookmark-fill' : 'bi bi-bookmark'"></i>
        </button>

        <button
          type="button"
          class="btn btn-sm veylo-btn-ghost"
          :title="t('share.sharePost')"
          :aria-label="t('share.sharePost')"
          @click="sharePost"
        >
          <i class="bi bi-share"></i>
        </button>
      </div>

      <div class="d-flex align-items-center gap-2">
        <button class="btn btn-sm veylo-btn-ghost" @click="showContextForm = !showContextForm" :title="t('post.addCommunityContext')">
          <i class="bi bi-journal-plus"></i>
        </button>
        <button class="btn btn-sm veylo-btn-ghost" @click="reportPost" :title="t('post.report')">
          <i class="bi bi-flag"></i>
        </button>
      </div>
    </div>

    <!-- Add Context Form -->
    <div v-if="showContextForm" class="mt-2 p-2 rounded" style="background: var(--veylo-surface-2)">
      <input v-model="contextSummary" class="form-control form-control-sm mb-2" :placeholder="t('post.contextPlaceholder')" />
      <input v-model="contextSource" class="form-control form-control-sm mb-2" :placeholder="t('post.sourcePlaceholder')" />
      <button class="btn btn-sm veylo-btn-primary" @click="submitContext">{{ t('post.submitContext') }}</button>
    </div>

    <!-- Threaded Comments Drawer -->
    <div v-if="showComments" class="mt-3 pt-2 border-top" style="border-color: var(--veylo-border) !important">
      <div
        v-if="replyToComment"
        class="d-flex align-items-center justify-content-between small px-2 py-1 rounded mb-2"
        style="background: var(--veylo-surface-2)"
      >
        <span>
          <i class="bi bi-reply text-primary me-1"></i>
          {{ t('post.replyingToComment', { username: replyToComment.author?.username || '' }) }}
        </span>
        <button type="button" class="btn btn-sm p-0 border-0 bg-transparent" @click="replyToComment = null">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>

      <div class="d-flex gap-2 mb-3 align-items-center">
        <EmojiPickerButton placement="top" align="start" @select="insertCommentEmoji" />
        <input
          ref="commentInputRef"
          v-model="newComment"
          class="form-control form-control-sm"
          :placeholder="t('post.replyPlaceholder')"
          @keyup.enter="submitComment"
        />
        <button class="btn btn-sm veylo-btn-primary text-nowrap" @click="submitComment">{{ t('common.reply') }}</button>
      </div>

      <div v-for="c in topLevelComments" :key="c._id" class="mb-2">
        <!-- Parent Comment -->
        <div class="p-2 rounded small" style="background: var(--veylo-surface-2)">
          <div class="d-flex align-items-start gap-2">
            <img
              :src="c.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${c.author?.username}`"
              class="veylo-avatar flex-shrink-0"
              style="width: 28px; height: 28px"
              :alt="c.author?.fullName"
            />
            <div class="flex-grow-1">
              <div class="d-flex align-items-center flex-wrap gap-1">
                <span class="fw-semibold">{{ c.author?.fullName }}</span>
                <HumanIdBadge :verified="c.author?.isVerifiedHuman" compact />
                <span class="veylo-text-muted">@{{ c.author?.username }}</span>
              </div>
              <div class="mt-1"><RichText :text="c.content" /></div>
              <div class="d-flex align-items-center gap-3 mt-1 veylo-text-muted">
                <button
                  type="button"
                  class="btn btn-sm p-0 border-0 bg-transparent d-inline-flex align-items-center gap-1"
                  :class="c.viewerLiked ? 'text-danger' : 'veylo-text-muted'"
                  @click="likeComment(c)"
                >
                  <i :class="c.viewerLiked ? 'bi bi-heart-fill' : 'bi bi-heart'"></i>
                  <span v-if="!hideCounters">{{ c.likesCount || 0 }}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-sm p-0 border-0 bg-transparent veylo-text-muted"
                  @click="replyToComment = c"
                >
                  <i class="bi bi-reply me-1"></i>{{ t('common.reply') }}
                </button>
                <button
                  v-if="canDeleteComment(c)"
                  type="button"
                  class="btn btn-sm p-0 border-0 bg-transparent text-danger"
                  :title="t('post.deleteCommentTitle')"
                  @click="deleteComment(c)"
                >
                  <i class="bi bi-trash"></i>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Nested Replies -->
        <div
          v-for="r in repliesFor(c._id)"
          :key="r._id"
          class="p-2 rounded small mt-1"
          style="margin-inline-start: 1.75rem; background: var(--veylo-surface-2); border-inline-start: 2px solid var(--veylo-primary)"
        >
          <div class="d-flex align-items-start gap-2">
            <img
              :src="r.author?.avatarUrl || `https://api.dicebear.com/9.x/avataaars/svg?seed=${r.author?.username}`"
              class="veylo-avatar flex-shrink-0"
              style="width: 24px; height: 24px"
              :alt="r.author?.fullName"
            />
            <div class="flex-grow-1">
              <div class="d-flex align-items-center flex-wrap gap-1">
                <span class="fw-semibold">{{ r.author?.fullName }}</span>
                <HumanIdBadge :verified="r.author?.isVerifiedHuman" compact />
                <span class="veylo-text-muted">@{{ r.author?.username }}</span>
              </div>
              <div class="mt-1"><RichText :text="r.content" /></div>
              <div class="d-flex align-items-center gap-3 mt-1 veylo-text-muted">
                <button
                  type="button"
                  class="btn btn-sm p-0 border-0 bg-transparent d-inline-flex align-items-center gap-1"
                  :class="r.viewerLiked ? 'text-danger' : 'veylo-text-muted'"
                  @click="likeComment(r)"
                >
                  <i :class="r.viewerLiked ? 'bi bi-heart-fill' : 'bi bi-heart'"></i>
                  <span v-if="!hideCounters">{{ r.likesCount || 0 }}</span>
                </button>
                <button
                  type="button"
                  class="btn btn-sm p-0 border-0 bg-transparent veylo-text-muted"
                  @click="replyToComment = c"
                >
                  <i class="bi bi-reply me-1"></i>{{ t('common.reply') }}
                </button>
                <button
                  v-if="canDeleteComment(r)"
                  type="button"
                  class="btn btn-sm p-0 border-0 bg-transparent text-danger"
                  :title="t('post.deleteCommentTitle')"
                  @click="deleteComment(r)"
                >
                  <i class="bi bi-trash"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </article>

  <!-- Edit Post Modal -->
  <Teleport to="body">
    <div
      v-if="showEditModal"
      class="veylo-modal-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 1090"
      role="dialog"
      aria-modal="true"
      @click.self="closeEditModal"
    >
      <div class="veylo-card p-4" style="max-width: 520px; width: 100%">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="fw-bold mb-0">{{ t('post.editPostTitle') }}</h5>
          <button type="button" class="btn btn-sm veylo-btn-ghost" @click="closeEditModal">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <input
          v-if="post.type === 'article'"
          v-model="editForm.articleTitle"
          type="text"
          class="form-control mb-2 fw-bold"
          :placeholder="t('composer.articleHeadline')"
        />
        <textarea
          ref="editTextareaRef"
          v-model="editForm.content"
          rows="4"
          class="form-control mb-3"
        ></textarea>

        <div class="d-flex justify-content-between align-items-center gap-2">
          <div class="d-flex align-items-center gap-2">
            <EmojiPickerButton placement="top" align="start" @select="insertEditEmoji" />
            <select v-model="editForm.visibility" class="form-select form-select-sm w-auto">
            <option value="public">🌍 {{ t('common.public') }}</option>
            <option value="followers">👥 {{ t('common.followers') }}</option>
            <option value="friends">💜 {{ t('common.friends') }}</option>
            <option value="private">🔒 {{ t('common.onlyMe') }}</option>
          </select>
          </div>

          <div class="d-flex gap-2">
            <button type="button" class="btn btn-sm veylo-btn-ghost px-3" @click="closeEditModal">
              {{ t('common.cancel') }}
            </button>
            <button
              type="button"
              class="btn btn-sm veylo-btn-primary px-4"
              :disabled="savingEdit"
              @click="saveEdit"
            >
              {{ savingEdit ? t('common.saving') : t('post.saveEditBtn') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>

  <!-- Edit History Modal (Context Before Sharing) -->
  <Teleport to="body">
    <div
      v-if="showHistoryModal"
      class="veylo-modal-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 1090"
      role="dialog"
      aria-modal="true"
      @click.self="showHistoryModal = false"
    >
      <div class="veylo-card p-4" style="max-width: 520px; width: 100%; max-height: 80vh; overflow-y: auto">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h5 class="fw-bold mb-0">{{ t('post.editHistoryTitle') }}</h5>
          <button type="button" class="btn btn-sm veylo-btn-ghost" @click="showHistoryModal = false">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <div class="p-3 rounded mb-2" style="background: rgba(79, 70, 229, 0.1); border-inline-start: 3px solid var(--veylo-primary)">
          <div class="small fw-bold text-primary mb-1">{{ t('post.currentVersion') }}</div>
          <div style="white-space: pre-wrap">{{ localContent }}</div>
        </div>

        <div
          v-for="(h, idx) in reversedHistory"
          :key="idx"
          class="p-3 rounded mb-2"
          style="background: var(--veylo-surface-2)"
        >
          <div class="small veylo-text-muted mb-1">
            {{ t('post.previousVersionAt', { date: formatTime(h.editedAt) }) }}
          </div>
          <div style="white-space: pre-wrap">{{ h.previousContent }}</div>
        </div>
      </div>
    </div>
  </Teleport>

  <!-- Branded Delete Confirmation Modal -->
  <Teleport to="body">
    <div
      v-if="showDeleteConfirm"
      class="veylo-modal-backdrop position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
      style="background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(4px); z-index: 1090"
      role="dialog"
      aria-modal="true"
      @click.self="closeDeleteConfirm"
    >
      <div class="veylo-card p-4" style="max-width: 420px; width: 100%">
        <div class="d-flex align-items-center gap-3 mb-3">
          <div
            class="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
            style="width: 44px; height: 44px; background: rgba(239, 68, 68, 0.14); color: var(--veylo-danger)"
          >
            <i class="bi bi-trash3-fill fs-5"></i>
          </div>
          <h5 class="fw-bold mb-0">{{ t('post.deleteConfirmTitle') }}</h5>
        </div>

        <p class="small veylo-text-muted mb-4" style="line-height: 1.55">
          {{ t('post.deleteConfirmBody') }}
        </p>

        <div class="d-flex justify-content-end gap-2">
          <button
            type="button"
            class="btn btn-sm veylo-btn-ghost px-3"
            :disabled="deleting"
            @click="closeDeleteConfirm"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-danger rounded-pill px-4 fw-semibold"
            :disabled="deleting"
            @click="confirmDelete"
          >
            {{ deleting ? t('post.deleting') : t('post.confirmDeleteBtn') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>

  <MediaLightbox
    :show="lightboxOpen"
    :images="lightboxImages"
    :start-index="lightboxIndex"
    @close="lightboxOpen = false"
  />
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
import { useStore } from 'vuex';
import { useRoute, useRouter } from 'vue-router';
import api from '@/services/api';
import HumanIdBadge from '@/components/common/HumanIdBadge.vue';
import ReputationBadge from '@/components/common/ReputationBadge.vue';
import RichText from '@/components/common/RichText.vue';
import MediaLightbox from '@/components/common/MediaLightbox.vue';
import EmojiPickerButton from '@/components/common/EmojiPickerButton.vue';
import { insertTextAtCursor } from '@/helpers/emoji';
import { REACTION_TYPES } from '@/constants';
import { useI18n } from '@/composables/useI18n';
import { useShare } from '@/composables/useShare';

const props = defineProps({
  post: { type: Object, required: true },
  defaultShowComments: { type: Boolean, default: false },
});
const emit = defineEmits(['deleted', 'updated']);

const store = useStore();
const route = useRoute();
const router = useRouter();
const { lang, locale, t } = useI18n();
const { shareItem } = useShare();

const hideCounters = computed(() => store.getters['auth/hideEngagementCounters']);
const currentUserId = computed(() => String(store.state.auth.user?.id || ''));
const isMine = computed(() => currentUserId.value === String(props.post.author?._id));
const isMod = computed(() => ['admin', 'moderator'].includes(store.state.auth.user?.role));

// Local reactive mirrors so edits update cleanly without mutating props
const localContent = ref(props.post.content || '');
const localArticleTitle = ref(props.post.articleTitle || '');
const localVisibility = ref(props.post.visibility || 'public');
const localIsEdited = ref(Boolean(props.post.isEdited));
const localEditHistory = ref([...(props.post.editHistory || [])]);

watch(
  () => props.post,
  (next) => {
    localContent.value = next.content || '';
    localArticleTitle.value = next.articleTitle || '';
    localVisibility.value = next.visibility || 'public';
    localIsEdited.value = Boolean(next.isEdited);
    localEditHistory.value = [...(next.editHistory || [])];
  }
);

const viewerReaction = ref(props.post.viewerReaction || null);
const showReactionPicker = ref(false);
const likesCount = ref(props.post.stats?.likesCount || 0);
const commentsCount = ref(props.post.stats?.commentsCount || 0);
const bookmarked = ref(Boolean(props.post.viewerBookmarked));

const showComments = ref(false);
const comments = ref([]);
const newComment = ref('');
const commentInputRef = ref(null);
const editTextareaRef = ref(null);
const replyToComment = ref(null);

const translatedText = ref('');
const showTranslated = ref(false);
const translatedTargetLang = ref('en');
const translationFeedbackSent = ref(false);
const whyReasons = ref([]);

const showContextForm = ref(false);
const contextSummary = ref('');
const contextSource = ref('');

const showEditModal = ref(false);
const savingEdit = ref(false);
const editForm = reactive({
  articleTitle: '',
  content: '',
  visibility: 'public',
});
const showHistoryModal = ref(false);

const showDeleteConfirm = ref(false);
const deleting = ref(false);
const isDeletedLocal = ref(false);

const lightboxOpen = ref(false);
const lightboxIndex = ref(0);
const activeSlide = ref(0);
let carouselTouchX = 0;

const imageMedia = computed(() =>
  (props.post.media || []).filter((m) => m.kind === 'image' && m.url)
);
const nonCarouselMedia = computed(() => {
  if (imageMedia.value.length >= 2) {
    return (props.post.media || []).filter((m) => m.kind !== 'image');
  }
  return props.post.media || [];
});
const lightboxImages = computed(() =>
  imageMedia.value.map((m) => ({ url: m.url, alt: t('post.attachmentAlt') }))
);

function prevSlide() {
  if (activeSlide.value > 0) activeSlide.value -= 1;
}

function nextSlide() {
  if (activeSlide.value < imageMedia.value.length - 1) activeSlide.value += 1;
}

function onCarouselTouchStart(e) {
  carouselTouchX = e.changedTouches?.[0]?.clientX || 0;
}

function onCarouselTouchEnd(e) {
  const endX = e.changedTouches?.[0]?.clientX || 0;
  const delta = endX - carouselTouchX;
  if (Math.abs(delta) < 40) return;
  const isRtl = lang.value === 'ar';
  if (delta < 0) {
    isRtl ? prevSlide() : nextSlide();
  } else {
    isRtl ? nextSlide() : prevSlide();
  }
}

function sharePost() {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  shareItem({
    title: `${props.post.author?.fullName || 'VEYLO'} on VEYLO`,
    text: (localContent.value || '').slice(0, 140),
    url: `${origin}/share/post/${props.post._id}`,
  });
}

function openLightbox(url) {
  const idx = lightboxImages.value.findIndex((img) => img.url === url);
  lightboxIndex.value = idx >= 0 ? idx : 0;
  lightboxOpen.value = true;
}

function linkDomain(rawUrl = '') {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

const displayedText = computed(() =>
  showTranslated.value && translatedText.value ? translatedText.value : localContent.value
);

const reversedHistory = computed(() => [...localEditHistory.value].reverse());

const topLevelComments = computed(() =>
  comments.value.filter((c) => !c.parentComment)
);

function repliesFor(parentId) {
  return comments.value.filter((c) => String(c.parentComment) === String(parentId));
}

function canDeleteComment(c) {
  return (
    currentUserId.value === String(c.author?._id || c.author) ||
    isMine.value ||
    isMod.value
  );
}

function reactionIconClass(id) {
  if (id === 'like') return 'bi bi-hand-thumbs-up-fill text-primary';
  if (id === 'love') return 'bi bi-heart-fill text-danger';
  if (id === 'insightful') return 'bi bi-lightbulb-fill text-warning';
  if (id === 'celebrate') return 'bi bi-award-fill text-success';
  if (id === 'support') return 'bi bi-shield-check text-info';
  return 'bi bi-heart';
}

const activeReactionMeta = computed(() => {
  if (!viewerReaction.value) {
    return { iconClass: 'bi bi-heart', labelKey: 'reactions.like' };
  }
  const found = REACTION_TYPES.find((r) => r.id === viewerReaction.value) || REACTION_TYPES[0];
  return {
    iconClass: reactionIconClass(found.id),
    labelKey: found.labelKey,
  };
});

function formatTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(locale.value, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function setReaction(type) {
  const prev = viewerReaction.value;
  showReactionPicker.value = false;
  const { data } = await api.post(`/posts/${props.post._id}/react`, { type });
  const nextReacted = Boolean(data.data.reacted);
  viewerReaction.value = nextReacted ? data.data.type : null;
  if (!prev && nextReacted) {
    likesCount.value += 1;
  } else if (prev && !nextReacted) {
    likesCount.value = Math.max(0, likesCount.value - 1);
  }
}

async function toggleComments() {
  showComments.value = !showComments.value;
  if (showComments.value && comments.value.length === 0) {
    const { data } = await api.get(`/posts/${props.post._id}/comments`);
    comments.value = data.data || [];
  }
}

function insertCommentEmoji(emoji) {
  const { value, cursor } = insertTextAtCursor(commentInputRef.value, newComment.value, emoji);
  newComment.value = value;
  setTimeout(() => {
    commentInputRef.value?.focus();
    commentInputRef.value?.setSelectionRange(cursor, cursor);
  }, 0);
}

function insertEditEmoji(emoji) {
  const { value, cursor } = insertTextAtCursor(editTextareaRef.value, editForm.content, emoji);
  editForm.content = value;
  setTimeout(() => {
    editTextareaRef.value?.focus();
    editTextareaRef.value?.setSelectionRange(cursor, cursor);
  }, 0);
}

async function submitComment() {
  if (!newComment.value.trim()) return;
  const { data } = await api.post(`/posts/${props.post._id}/comments`, {
    content: newComment.value,
    parentComment: replyToComment.value?._id || null,
  });
  comments.value.push(data.data);
  commentsCount.value += 1;
  newComment.value = '';
  replyToComment.value = null;
}

async function likeComment(c) {
  const { data } = await api.post(`/posts/comments/${c._id}/like`);
  c.viewerLiked = Boolean(data.data.liked);
  c.likesCount = data.data.likesCount;
}

async function deleteComment(c) {
  await api.delete(`/posts/comments/${c._id}`);
  comments.value = comments.value.filter(
    (item) => String(item._id) !== String(c._id) && String(item.parentComment) !== String(c._id)
  );
  commentsCount.value = Math.max(0, commentsCount.value - 1);
}

async function repost() {
  await store.dispatch('feed/createPost', {
    content: t('post.repostedFrom', { username: props.post.author?.username }),
    repostOf: props.post._id,
    isQuoteRepost: true,
  });
  store.dispatch('ui/notify', { message: t('post.repostedToast'), variant: 'success' });
}

async function toggleBookmark() {
  const { data } = await api.post(`/posts/${props.post._id}/bookmark`);
  bookmarked.value = data.data.bookmarked;
  store.dispatch('ui/notify', {
    message: bookmarked.value ? t('post.savedBookmarkToast') : t('post.removedBookmarkToast'),
    variant: 'info',
  });
}

async function votePoll(optionId) {
  try {
    const { data } = await api.post(`/posts/${props.post._id}/poll/vote`, { optionId });
    props.post.poll.options = data.data.options;
  } catch (err) {
    store.dispatch('ui/notify', { message: err.response?.data?.error?.message || t('post.voteFailed'), variant: 'warning' });
  }
}

async function translatePost() {
  const targetLang = props.post.language === 'ar' ? 'en' : lang.value === 'ar' ? 'ar' : 'ar';
  const { data } = await api.post(`/posts/${props.post._id}/translate`, { targetLang });
  translatedText.value = data.data.translatedText;
  translatedTargetLang.value = targetLang;
  translationFeedbackSent.value = false;
  showTranslated.value = true;
}

async function sendTranslationFeedback(rating) {
  await api.post(`/posts/${props.post._id}/translation-feedback`, {
    rating,
    targetLang: translatedTargetLang.value,
  });
  translationFeedbackSent.value = true;
}

async function toggleWhy() {
  if (whyReasons.value.length) {
    whyReasons.value = [];
    return;
  }
  const { data } = await api.get(`/posts/${props.post._id}/why-recommended`, {
    params: { lang: lang.value },
  });
  whyReasons.value = data.data.reasons;
}

async function submitContext() {
  if (contextSummary.value.trim().length < 10) return;
  const { data } = await api.post(`/posts/${props.post._id}/context-notes`, {
    summary: contextSummary.value,
    sources: contextSource.value.trim() ? [contextSource.value.trim()] : [],
  });
  props.post.contextNotes = data.data;
  contextSummary.value = '';
  contextSource.value = '';
  showContextForm.value = false;
  store.dispatch('ui/notify', { message: t('post.contextAddedToast'), variant: 'success' });
}

async function reportPost() {
  await api.post('/privacy/reports', {
    targetType: 'post',
    targetId: props.post._id,
    reason: 'other',
    details: t('post.reportedFromFeed'),
  });
  store.dispatch('ui/notify', { message: t('post.reportSubmittedToast'), variant: 'warning' });
}

function openEditModal() {
  editForm.articleTitle = localArticleTitle.value;
  editForm.content = localContent.value;
  editForm.visibility = localVisibility.value;
  showEditModal.value = true;
}

function closeEditModal() {
  if (savingEdit.value) return;
  showEditModal.value = false;
}

async function saveEdit() {
  if (!editForm.content.trim()) return;
  savingEdit.value = true;
  try {
    const { data } = await api.patch(`/posts/${props.post._id}`, {
      articleTitle: editForm.articleTitle,
      content: editForm.content,
      visibility: editForm.visibility,
    });
    const updated = data.data;
    localContent.value = updated.content || '';
    localArticleTitle.value = updated.articleTitle || '';
    localVisibility.value = updated.visibility || localVisibility.value;
    localIsEdited.value = Boolean(updated.isEdited);
    localEditHistory.value = [...(updated.editHistory || [])];
    store.commit('feed/UPDATE_POST', updated);
    emit('updated', updated);
    showEditModal.value = false;
    store.dispatch('ui/notify', { message: t('post.postUpdatedToast'), variant: 'success' });
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Failed to update post',
      variant: 'danger',
    });
  } finally {
    savingEdit.value = false;
  }
}

function closeDeleteConfirm() {
  if (deleting.value) return;
  showDeleteConfirm.value = false;
}

function handleEscapeKey(e) {
  if (e.key !== 'Escape') return;
  if (showDeleteConfirm.value && !deleting.value) {
    showDeleteConfirm.value = false;
  } else if (showEditModal.value && !savingEdit.value) {
    showEditModal.value = false;
  } else if (showHistoryModal.value) {
    showHistoryModal.value = false;
  }
}

async function confirmDelete() {
  deleting.value = true;
  try {
    await store.dispatch('feed/deletePost', props.post._id);
    showDeleteConfirm.value = false;
    isDeletedLocal.value = true;
    emit('deleted', props.post._id);
    store.dispatch('ui/notify', { message: t('post.deletedToast'), variant: 'secondary' });
    if (route?.name === 'post-detail') {
      router.push('/feed');
    }
  } catch (err) {
    store.dispatch('ui/notify', {
      message: err.response?.data?.error?.message || 'Failed to delete post',
      variant: 'danger',
    });
  } finally {
    deleting.value = false;
  }
}

let reactionCloseTimer = null;

function openReactionPicker() {
  if (reactionCloseTimer) {
    clearTimeout(reactionCloseTimer);
    reactionCloseTimer = null;
  }
  showReactionPicker.value = true;
}

function scheduleCloseReactionPicker() {
  if (reactionCloseTimer) clearTimeout(reactionCloseTimer);
  reactionCloseTimer = setTimeout(() => {
    showReactionPicker.value = false;
    reactionCloseTimer = null;
  }, 180);
}

onMounted(() => {
  if (props.defaultShowComments) {
    toggleComments();
  }
  window.addEventListener('keydown', handleEscapeKey);
});

onUnmounted(() => {
  if (reactionCloseTimer) clearTimeout(reactionCloseTimer);
  window.removeEventListener('keydown', handleEscapeKey);
});
</script>

<style scoped>
.veylo-reaction-popover {
  position: absolute;
  bottom: 100%;
  inset-inline-start: 0;
  padding-bottom: 8px;
  z-index: 1050;
}
.veylo-reaction-picker {
  border-radius: 999px;
  white-space: nowrap;
}
.veylo-reaction-option {
  width: 34px;
  height: 34px;
  font-size: 1.05rem;
  transition: transform 0.14s ease, background 0.14s ease;
}
.veylo-reaction-option:hover {
  transform: scale(1.24) translateY(-2px);
}
.veylo-post-media-frame {
  background: var(--veylo-surface-2);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: center;
  max-height: 540px;
}
.veylo-post-media-img {
  max-height: 540px;
  max-width: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
  cursor: zoom-in;
}
.veylo-carousel-counter {
  position: absolute;
  top: 10px;
  inset-inline-end: 10px;
  font-size: 0.72rem;
  z-index: 2;
}
.veylo-carousel-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
  border: 0;
}
.veylo-carousel-btn:disabled {
  opacity: 0.35;
}
.veylo-carousel-prev {
  inset-inline-start: 10px;
}
.veylo-carousel-next {
  inset-inline-end: 10px;
}
.veylo-carousel-dots {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 2;
  background: rgba(15, 23, 42, 0.45);
  padding: 4px 8px;
  border-radius: 999px;
}
.veylo-carousel-dot {
  width: 7px;
  height: 7px;
  background: rgba(255, 255, 255, 0.55);
  cursor: pointer;
}
.veylo-carousel-dot.active {
  background: #ffffff;
  transform: scale(1.25);
}
</style>
