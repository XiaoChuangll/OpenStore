<template>
  <el-card class="overview-card" shadow="hover">
    <template #header>
      <div class="card-header">
        <div class="header-left">
          <span class="card-title">市场概览</span>
          <span class="card-desc">HarmonyOS 生态数据</span>
          <MaintenanceTag />
        </div>
        <div v-if="marketInfo.app_count?.max_download_count" class="volume-badge">
          <span class="volume-dot"></span>
          <span class="volume-label">鸿蒙装机量</span>
          <strong class="volume-value">
            <AnimatedNumber :value="marketInfo.app_count.max_download_count" />
          </strong>
        </div>
      </div>
    </template>

    <div class="stat-grid">
      <div class="stat-cell stat-cell--primary">
        <span class="stat-label"><i class="stat-dot"></i>应用总数量</span>
        <div class="stat-value">
          <span v-if="showSkeleton" class="stat-skeleton" aria-hidden="true"></span>
          <AnimatedNumber v-else :value="marketInfo.app_count?.total || 0" />
        </div>
      </div>
      <div class="stat-cell stat-cell--success">
        <span class="stat-label"><i class="stat-dot"></i>元服务总数</span>
        <div class="stat-value">
          <span v-if="showSkeleton" class="stat-skeleton" aria-hidden="true"></span>
          <AnimatedNumber v-else :value="marketInfo.app_count?.atomic_services || 0" />
        </div>
      </div>
      <div class="stat-cell stat-cell--warning">
        <span class="stat-label"><i class="stat-dot"></i>开发者总数</span>
        <div class="stat-value">
          <span v-if="showSkeleton" class="stat-skeleton" aria-hidden="true"></span>
          <AnimatedNumber v-else :value="marketInfo.developer_count || 0" />
        </div>
      </div>
      <div class="stat-cell stat-cell--danger">
        <span class="stat-label"><i class="stat-dot"></i>专题总数量</span>
        <div class="stat-value">
          <span v-if="showSkeleton" class="stat-skeleton" aria-hidden="true"></span>
          <AnimatedNumber v-else :value="marketInfo.substance_count || 0" />
        </div>
      </div>
    </div>
  </el-card>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { hmApi } from '../services/hm-api';
import AnimatedNumber from './AnimatedNumber.vue';
import MaintenanceTag from './MaintenanceTag.vue';

interface AppCount {
  apps: number;
  atomic_services: number;
  max_download_count: number;
  total: number;
}

interface MarketInfo {
  app_count: AppCount;
  developer_count: number;
  substance_count: number;
  [key: string]: any;
}

const marketInfo = ref<Partial<MarketInfo>>({});
const loading = ref(false);
/** 数字位置在加载中/没数据时用数字骨架占位 */
const showSkeleton = computed(() => loading.value || !marketInfo.value?.app_count);

const fetchMarketInfo = async () => {
  loading.value = true;
  try {
    // 使用 hmApi 进行请求，享受自动降级和缓存功能
    const response = await hmApi.get<any>('/market_info');
    // response is { success: true, data: { ... } }
    marketInfo.value = response.data || {};
  } catch (error) {
    console.error('Failed to fetch market info:', error);
  } finally {
    loading.value = false;
  }
};

onMounted(() => {
  fetchMarketInfo();
});
</script>

<style scoped>
.overview-card {
  margin-bottom: 20px;
}

/* —— 头部：标题 + 装机量高亮胶囊 —— */
.overview-card :deep(.el-card__header) {
  padding: 14px 18px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.card-desc {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.volume-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 30%, var(--el-border-color));
  background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);
  font-size: 12px;
  white-space: nowrap;
}

.volume-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
  flex: none;
}

.volume-label {
  color: var(--el-text-color-secondary);
}

.volume-value {
  color: var(--el-color-primary);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* —— 数据网格：大字号 + 竖向发丝分隔线 —— */
.overview-card :deep(.el-card__body) {
  padding: 0;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.stat-cell {
  padding: 18px 20px;
  border-left: 1px solid var(--el-border-color-lighter);
  min-width: 0;
}

.stat-cell:first-child {
  border-left: 0;
}

.stat-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.stat-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--el-color-primary);
  flex: none;
}

.stat-cell--success .stat-dot {
  background: var(--el-color-success);
}

.stat-cell--warning .stat-dot {
  background: var(--el-color-warning);
}

.stat-cell--danger .stat-dot {
  background: var(--el-color-danger);
}

.stat-value {
  margin-top: 8px;
  font-size: 26px;
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: -0.6px;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

/* 数字骨架：只在数字位置占位，不盖整张卡 */
.stat-skeleton {
  display: inline-block;
  width: 88px;
  height: 26px;
  border-radius: 6px;
  background: var(--el-fill-color);
  animation: stat-skeleton-pulse 1.4s ease-in-out infinite;
}

@keyframes stat-skeleton-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}

@media (max-width: 768px) {
  .stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .stat-cell {
    padding: 14px 16px;
    border-left: 0;
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .stat-cell:nth-child(1),
  .stat-cell:nth-child(2) {
    border-top: 0;
  }

  .stat-cell:nth-child(even) {
    border-left: 1px solid var(--el-border-color-lighter);
  }

  .stat-value {
    font-size: 22px;
  }

  .card-desc {
    display: none;
  }
}
</style>
