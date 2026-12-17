<template>
  <section
    v-if="track"
    class="rail-player"
    :class="{ 'is-playing': isPlaying }"
    aria-label="迷你播放器"
  >
    <div class="rp-head">
      <span class="rp-eq" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="rp-state">{{ stateText }}</span>
      <span v-if="isFm" class="rp-badge">FM</span>
      <button
        type="button"
        class="rp-toggle"
        :title="isPlaying ? '暂停' : '播放'"
        :aria-label="isPlaying ? '暂停' : '播放'"
        @click="playerStore.togglePlay()"
      >
        <MediaIcon :name="isPlaying ? 'pause' : 'play'" class="rp-toggle-icon" />
      </button>
    </div>

    <button type="button" class="rp-main" :title="`打开播放页 · ${track.name}`" @click="openPlayer">
      <img class="rp-cover" :src="cover" alt="" />
      <span class="rp-text">
        <span class="rp-name" :title="track.name">{{ track.name }}</span>
        <span class="rp-artist" :title="artist">{{ artist }}</span>
      </span>
    </button>

    <div class="rp-foot">
      <span class="rp-time is-current">{{ formatTime(playerStore.currentTime) }}</span>
      <span class="rp-time">{{ formatTime(duration) }}</span>
    </div>

    <div class="rp-progress" aria-hidden="true">
      <span :style="{ width: `${progress}%` }"></span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import MediaIcon from './MediaIcon.vue';
import { usePlayerStore } from '../stores/player';

const DEFAULT_COVER = 'https://p2.music.126.net/6y-UleORITEDbvrOLV0Q8A==/5639395138885805.jpg';

const router = useRouter();
const playerStore = usePlayerStore();

const track = computed(() => playerStore.currentTrack);
const isPlaying = computed(() => playerStore.isPlaying);
const isFm = computed(() => playerStore.playMode === 'fm');

const cover = computed(
  () =>
    track.value?.picUrl ||
    track.value?.al?.picUrl ||
    track.value?.album?.picUrl ||
    DEFAULT_COVER
);

const artist = computed(() => {
  const list = track.value?.ar || track.value?.artists || [];
  const names = list.map((item) => item?.name).filter(Boolean);
  return names.length ? names.join(' / ') : '未知歌手';
});

const duration = computed(() => {
  if (playerStore.duration > 0) return playerStore.duration;
  const raw = track.value?.dt || track.value?.duration || 0;
  return raw > 1000 ? raw / 1000 : raw;
});

const progress = computed(() => {
  if (!duration.value || !Number.isFinite(duration.value)) return 0;
  return Math.min(100, Math.max(0, (playerStore.currentTime / duration.value) * 100));
});

const stateText = computed(() => {
  if (playerStore.loading) return '加载中';
  return isPlaying.value ? '正在播放' : '已暂停';
});

const formatTime = (sec: number) => {
  if (!sec || !Number.isFinite(sec)) return '00:00';
  const total = Math.max(0, Math.floor(sec));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

const openPlayer = () => {
  void router.push('/player');
};
</script>

<style scoped>
.rail-player {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  margin: 0;
  padding: 10px 12px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  transition: border-color 0.22s ease, box-shadow 0.22s ease;
}

.rail-player:hover {
  border-color: var(--el-border-color);
  box-shadow: var(--card-shadow-hover);
}

.rp-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  margin-bottom: 8px;
}

.rp-main {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-width: 0;
  margin-bottom: 8px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.rp-cover {
  width: 42px;
  height: 42px;
  flex: none;
  border-radius: 10px;
  object-fit: cover;
  background: var(--el-fill-color);
}

.rp-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.rp-state {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.rail-player.is-playing .rp-state {
  color: var(--el-color-primary);
}

.rp-badge {
  flex: none;
  padding: 1px 4px;
  border-radius: 999px;
  font-size: 8px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 14%, transparent);
}

.rp-toggle {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  margin-left: auto;
  flex: none;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--el-color-primary);
  cursor: pointer;
  transition: color 0.16s ease, transform 0.16s ease;
}

.rp-toggle:hover {
  color: var(--el-color-primary-dark-2);
  transform: scale(1.08);
}

.rp-toggle:active {
  transform: scale(0.92);
}

.rp-toggle-icon {
  font-size: 24px;
}

.rp-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 1.5px;
  width: 8px;
  height: 9px;
  flex: none;
}

.rp-eq i {
  width: 2px;
  height: 5px;
  border-radius: 1px;
  background: var(--el-color-primary);
  transform-origin: bottom;
  animation: rp-eq-bounce 0.8s ease-in-out infinite;
}

.rp-eq i:nth-child(2) {
  height: 8px;
  animation-delay: 0.16s;
}

.rp-eq i:nth-child(3) {
  height: 6px;
  animation-delay: 0.32s;
}

.rail-player:not(.is-playing) .rp-eq i {
  animation: none;
  opacity: 0.45;
  transform: scaleY(0.55);
}

@keyframes rp-eq-bounce {
  0%,
  100% {
    transform: scaleY(0.45);
  }
  50% {
    transform: scaleY(1);
  }
}

.rp-name,
.rp-artist {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rp-name {
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--el-text-color-primary);
}

.rp-artist {
  font-size: 10.5px;
  line-height: 1.3;
  color: var(--el-text-color-secondary);
}

.rp-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10.5px;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-placeholder);
}

.rp-time.is-current {
  color: var(--el-text-color-secondary);
}

.rp-progress {
  height: 4px;
  margin-top: auto;
  overflow: hidden;
  border-radius: 999px;
  background: var(--el-fill-color);
}

.rp-progress span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--el-color-primary);
  transition: width 0.18s linear;
}
</style>
