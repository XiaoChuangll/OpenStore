<template>
  <div
    ref="deckRef"
    class="rail-card-deck"
    :class="{ 'has-player': hasTrack }"
    @mouseenter="pause"
    @mouseleave="resume"
    @focusin="pause"
    @focusout="resume"
  >
    <div
      class="rail-card-layer"
      :class="{ 'is-active': activeCard === 'status' }"
      :aria-hidden="activeCard !== 'status'"
    >
      <SidebarSystemStatus />
    </div>
    <div
      class="rail-card-layer"
      :class="{ 'is-active': activeCard === 'player' }"
      :aria-hidden="activeCard !== 'player'"
    >
      <SidebarMiniPlayer v-if="hasTrack" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { usePlayerStore } from '../stores/player';
import SidebarMiniPlayer from './SidebarMiniPlayer.vue';
import SidebarSystemStatus from './SidebarSystemStatus.vue';

const CARD_SWITCH_MS = 5000;

type RailCard = 'status' | 'player';

const deckRef = ref<HTMLElement | null>(null);
const playerStore = usePlayerStore();
const hasTrack = computed(() => !!playerStore.currentTrack);
const activeCard = ref<RailCard>('status');
const isPaused = ref(false);

let switchTimer: ReturnType<typeof setTimeout> | undefined;

const clearTimer = () => {
  if (switchTimer !== undefined) {
    clearTimeout(switchTimer);
    switchTimer = undefined;
  }
};

const scheduleNext = () => {
  clearTimer();
  if (!hasTrack.value || isPaused.value) return;

  switchTimer = setTimeout(() => {
    activeCard.value = activeCard.value === 'player' ? 'status' : 'player';
    scheduleNext();
  }, CARD_SWITCH_MS);
};

const pause = () => {
  isPaused.value = true;
  clearTimer();
};

const resume = () => {
  const focusedInside = !!deckRef.value?.contains(document.activeElement);
  const hovered = !!deckRef.value?.matches(':hover');
  if (focusedInside || hovered) return;
  isPaused.value = false;
  scheduleNext();
};

watch(
  hasTrack,
  (has) => {
    clearTimer();
    activeCard.value = has ? 'player' : 'status';
    scheduleNext();
  },
  { immediate: true }
);

onBeforeUnmount(clearTimer);
</script>

<style scoped>
.rail-card-deck {
  position: relative;
  height: 132px;
  margin: 0 0 8px;
}

.rail-card-layer {
  position: absolute;
  inset: 0;
  z-index: 1;
  visibility: hidden;
  opacity: 0;
  transform: translateY(7px) scale(0.985);
  pointer-events: none;
  transition:
    opacity 0.24s ease,
    transform 0.34s cubic-bezier(0.22, 1, 0.36, 1),
    visibility 0s linear 0.34s;
}

.rail-card-layer.is-active {
  z-index: 2;
  visibility: visible;
  opacity: 1;
  transform: none;
  pointer-events: auto;
  transition:
    opacity 0.28s ease,
    transform 0.36s cubic-bezier(0.22, 1, 0.36, 1),
    visibility 0s;
}

@media (prefers-reduced-motion: reduce) {
  .rail-card-layer {
    transform: none;
    transition: opacity 0.12s ease, visibility 0s linear 0.12s;
  }

  .rail-card-layer.is-active {
    transition: opacity 0.12s ease, visibility 0s;
  }
}
</style>
