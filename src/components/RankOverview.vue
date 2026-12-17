<template>
  <div class="rank-overview">
    <el-tabs v-model="activeTab" class="rank-tabs" stretch>
      <el-tab-pane :label="labels.total" name="total" lazy>
        <div class="pane-stack" :class="{ 'classic-first': classicFirst }">
          <TopAppsStackedChart v-if="showStacked" class="rank-block-stacked" />
          <TotalDownloadRank v-if="showClassic" class="rank-block-classic" />
        </div>
      </el-tab-pane>
      <el-tab-pane :label="labels.growth" name="growth" lazy>
        <div class="pane-stack" :class="{ 'classic-first': classicFirst }">
          <TopAppsStackedChart v-if="showStacked" class="rank-block-stacked" title="增长最快的应用" rank-by="growth" />
          <GrowthChart v-if="showClassic" class="rank-block-classic" />
        </div>
      </el-tab-pane>
      <el-tab-pane :label="labels.history" name="history" lazy>
        <div class="pane-stack" :class="{ 'classic-first': classicFirst }">
          <TopAppsStackedChart v-if="showStacked" class="rank-block-stacked" title="热门应用累计下载量" mode="cumulative" :default-days="60" />
          <HistoryChart v-if="showClassic" class="rank-block-classic" />
        </div>
      </el-tab-pane>
      <el-tab-pane :label="labels.nonHuawei" name="non-huawei" lazy>
        <div class="pane-stack" :class="{ 'classic-first': classicFirst }">
          <!-- 分类两张卡共用：堆叠用量图跟着榜单卡的分类筛选走 -->
          <TopAppsStackedChart v-if="showStacked" class="rank-block-stacked" title="非华为应用用量" exclude-huawei :category="nonHuaweiCategory" />
          <NonHuaweiChart v-if="showClassic" v-model:category="nonHuaweiCategory" class="rank-block-classic" />
        </div>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import TotalDownloadRank from './TotalDownloadRank.vue';
import GrowthChart from './GrowthChart.vue';
import HistoryChart from './HistoryChart.vue';
import NonHuaweiChart from './NonHuaweiChart.vue';
import TopAppsStackedChart from './TopAppsStackedChart.vue';

// 榜单卡片展示配置。
const props = withDefaults(
  defineProps<{
    rankVariant?: 'classic' | 'stacked' | 'both';
    /** 两个都显示时谁在上面（默认堆叠用量图在上） */
    rankOrder?: 'stacked' | 'classic';
  }>(),
  {
    rankVariant: 'classic',
    rankOrder: 'stacked'
  }
);

const activeTab = ref('total');
/** 非华为榜的分类筛选：堆叠用量图 + 榜单卡共用 */
const nonHuaweiCategory = ref('');
const showStacked = computed(() => props.rankVariant !== 'classic');
const showClassic = computed(() => props.rankVariant !== 'stacked');
/** 只有「两个都显示」时顺序才有意义 */
const classicFirst = computed(() => props.rankVariant === 'both' && props.rankOrder === 'classic');

// 榜单页签名称。
const labels = {
  total: '总榜',
  growth: '飙升榜',
  history: '下载量',
  nonHuawei: '第三方'
};
</script>

<style scoped>
.rank-overview {
  margin-top: 20px;
}

/* 卡片顺序 */
.pane-stack {
  display: flex;
  flex-direction: column;
}

.rank-block-stacked { order: 1; }
.rank-block-classic { order: 2; }
.pane-stack.classic-first .rank-block-stacked { order: 2; }
.pane-stack.classic-first .rank-block-classic { order: 1; }

.pane-stack:not(.classic-first) .rank-block-classic:not(:only-child),
.pane-stack.classic-first .rank-block-stacked:not(:only-child) {
  margin-bottom: 0;
}

.rank-overview :deep(.chart-card) {
  margin-bottom: 20px;
}

:deep(.el-tabs__header) {
  margin-bottom: 20px;
}
:deep(.el-tabs__nav-wrap::after) {
  height: 1px;
}
/* 允许卡片阴影溢出页签内容区 */
:deep(.el-tabs__content) {
  overflow: visible;
}
</style>
