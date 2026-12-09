<template>
  <div class="rank-view">
    <el-card class="chart-card" shadow="hover">
      <template #header>
        <div class="card-header">
          <span class="card-title">评分榜</span>
          <span class="card-hint">按用户评分排序</span>
        </div>
      </template>
      <RankShowcase :rows="rows" :loading="loading" tone="warning" @select="openApp" />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import RankShowcase, { type ShowcaseRow } from '../components/RankShowcase.vue';
import { getRatingRanking } from '../services/next-api';

defineOptions({ name: 'RatingRankView' });

const router = useRouter();
const layoutStore = useLayoutStore();
const loading = ref(false);
const rows = ref<ShowcaseRow[]>([]);

const goHome = () => goBackOrHome(router);

const fetchData = async () => {
  loading.value = true;
  try {
    const items = await getRatingRanking({ limit: 50 });
    rows.value = items.map((item) => ({
      key: item.app_id,
      name: item.name,
      icon: item.icon_url,
      value: Number(item.average_rating) || 0,
      valueText: (Number(item.average_rating) || 0).toFixed(1),
      sub: `${(item.total_star_rating_count || 0).toLocaleString('zh-CN')} 人评分`,
      app_id: item.app_id,
      pkg_name: item.pkg_name,
    }));
  } catch {
    rows.value = [];
  } finally {
    loading.value = false;
  }
};

const openApp = (row: ShowcaseRow) => {
  if (!row?.app_id && !row?.pkg_name) return;
  router.push({ path: '/dashboard', query: { app_id: row.app_id, title: row.name } });
};

onMounted(() => {
  layoutStore.setPageInfo('评分榜', true, goHome);
  fetchData();
});
onActivated(() => {
  layoutStore.setPageInfo('评分榜', true, goHome);
});
onUnmounted(() => layoutStore.reset());
</script>

<style scoped>
.rank-view {
  padding: 20px;
  max-width: 1200px;
  margin: 0 auto;
}
.card-header {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}
.card-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.card-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
@media (max-width: 768px) {
  .rank-view {
    padding: 14px;
  }
}
</style>
