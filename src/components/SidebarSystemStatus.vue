<template>
  <!-- 侧栏底部的系统状态紧凑条：数据来自共享 store，点击进系统状态详情 -->
  <button class="rail-status" type="button" @click="goDetail" :title="`系统状态 · ${streamStatusText}`">
    <div class="rs-head">
      <span class="rs-dot" :class="{ 'is-online': isStreamConnected }"></span>
      <span class="rs-title">系统状态</span>
      <span
        class="rs-pill"
        :class="{ 'is-online': isStreamConnected && !isMaintenance, 'is-maintenance': isMaintenance }"
      >
        <template v-if="isMaintenance">维护中</template>
        <template v-else-if="isSyncing">同步中</template>
        <template v-else>{{ streamStatusText }}</template>
      </span>
    </div>

    <div class="rs-metrics">
      <div class="rs-metric is-success">
        <span class="rs-value">{{ fmt(syncStatus?.insertedCount) }}</span>
        <span class="rs-label">已插入</span>
      </div>
      <div class="rs-metric is-primary">
        <span class="rs-value">{{ fmt(syncStatus?.processedCount) }}</span>
        <span class="rs-label">已处理</span>
      </div>
      <div class="rs-metric is-danger">
        <span class="rs-value">{{ fmt(syncStatus?.failedCount) }}</span>
        <span class="rs-label">失败</span>
      </div>
    </div>

    <div class="rs-foot">
      <span class="rs-foot-label">距下次同步</span>
      <span v-if="isSyncing" class="rs-foot-value rs-syncing">
        <span class="rs-dots"><i></i><i></i><i></i></span>
      </span>
      <span v-else class="rs-foot-value">{{ syncStatus?.nextSyncTime || '--' }}</span>
    </div>

    <div v-if="isSyncing" class="rs-progress">
      <el-progress :percentage="syncStatus?.percentage ?? 0" :show-text="false" :stroke-width="4" />
    </div>
  </button>
</template>

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useSystemStatusStore } from '../stores/system-status';
import { isMaintenance } from '../services/upstream-status';

const router = useRouter();
const store = useSystemStatusStore();
const { syncStatus, isStreamConnected, streamStatusText } = storeToRefs(store);

const isSyncing = computed(() => !!syncStatus.value?.isSyncing);

const goDetail = () => {
  router.push({ name: 'system-status' });
};

/** 大数字压缩成 万 / 亿，窄侧栏里才塞得下 */
const fmt = (num?: number) => {
  const n = Number(num) || 0;
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

onMounted(() => store.start());
onBeforeUnmount(() => store.stop());
</script>

<style scoped>
.rail-status {
  flex: none;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  text-align: left;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color-lighter);
  cursor: pointer;
  transition: border-color 0.22s ease, box-shadow 0.22s ease;
}

.rail-status:hover {
  border-color: var(--el-border-color);
  box-shadow: var(--card-shadow-hover);
}

.rs-head {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 10px;
}

.rs-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: var(--el-color-danger);
}

.rs-dot.is-online {
  background: var(--el-color-success);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-success) 20%, transparent);
  animation: rs-breathe 2s infinite ease-in-out;
}

@keyframes rs-breathe {
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
}

.rs-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.rs-pill {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color);
  white-space: nowrap;
  max-width: 92px;
}

.rs-pill.is-online {
  color: var(--el-color-success);
  background: color-mix(in srgb, var(--el-color-success) 12%, transparent);
}

.rs-pill.is-maintenance {
  color: var(--el-color-warning);
  background: color-mix(in srgb, var(--el-color-warning) 14%, transparent);
}

.rs-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 10px;
}

.rs-metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

/* 三项指标：左右两项靠边、中间一项居中 */
.rs-metric:nth-child(1) {
  align-items: flex-start;
}

.rs-metric:nth-child(2) {
  align-items: center;
}

.rs-metric:nth-child(3) {
  align-items: flex-end;
}

.rs-value {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.3px;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rs-metric.is-success .rs-value { color: var(--el-color-success); }
.rs-metric.is-primary .rs-value { color: var(--el-color-primary); }
.rs-metric.is-danger .rs-value { color: var(--el-color-danger); }

.rs-label {
  font-size: 10.5px;
  color: var(--el-text-color-placeholder);
}

.rs-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.rs-foot-label {
  font-size: 11px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.rs-foot-value {
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* 「正在同步中」用跳动的小圆点代替静态省略号 */
.rs-syncing {
  display: inline-flex;
  align-items: center;
  color: var(--el-color-primary);
}

.rs-dots {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  margin-left: 3px;
}

.rs-dots i {
  width: 3.5px;
  height: 3.5px;
  border-radius: 50%;
  background: currentColor;
  animation: rs-dot-bounce 1.2s infinite ease-in-out;
}

.rs-dots i:nth-child(2) { animation-delay: 0.16s; }
.rs-dots i:nth-child(3) { animation-delay: 0.32s; }

@keyframes rs-dot-bounce {
  0%, 70%, 100% { opacity: 0.3; transform: translateY(0); }
  35% { opacity: 1; transform: translateY(-3px); }
}

.rs-progress {
  margin-top: auto;
}
</style>
