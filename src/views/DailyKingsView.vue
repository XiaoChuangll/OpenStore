<template>
  <div class="daily-kings-view">
    <div class="content">
      <RankHero
        :icon="Calendar"
        eyebrow="每日观察"
        title="每天谁是下载量最高的应用"
        description="排除华为与系统自带应用后，按报告日回看第三方应用当天新增下载量冠军。"
      >
        <template #highlights>
          <div class="highlight">
            <span>最新下载王</span>
            <strong :title="latestRecord?.app_name">{{ loading ? '加载中…' : latestRecord?.app_name || '—' }}</strong>
          </div>
          <div class="highlight">
            <span>最新日新增</span>
            <strong>{{ loading ? '加载中…' : latestRecord ? formatCount(latestRecord.daily_increment) : '—' }}</strong>
          </div>
          <div class="highlight">
            <span>登顶次数最多</span>
            <strong v-if="topLeader" :title="topLeader.app_name">
              {{ topLeader.app_name }} <small>{{ topLeader.count }} 次</small>
            </strong>
            <strong v-else>{{ loading ? '加载中…' : '—' }}</strong>
          </div>
        </template>

        <div class="filter-group is-wide">
          <span class="filter-label">时间范围</span>
          <el-radio-group v-model="rangeDays" size="small">
            <el-radio-button :label="30">30 天</el-radio-button>
            <el-radio-button :label="90">90 天</el-radio-button>
            <el-radio-button :label="180">180 天</el-radio-button>
            <el-radio-button :label="0">全部</el-radio-button>
          </el-radio-group>
        </div>

        <div class="filter-group">
          <span class="filter-label">登顶应用</span>
          <el-select
            v-model="selectedAppId"
            size="small"
            filterable
            clearable
            placeholder="全部应用"
          >
            <el-option label="全部应用" value="" />
            <el-option
              v-for="app in appOptions"
              :key="app.app_id"
              :label="`${app.app_name}（${app.count} 天）`"
              :value="app.app_id"
            />
          </el-select>
        </div>

        <div class="filter-group">
          <span class="filter-label">时间顺序</span>
          <el-radio-group v-model="order" size="small">
            <el-radio-button label="desc">最新在前</el-radio-button>
            <el-radio-button label="asc">最早在前</el-radio-button>
          </el-radio-group>
        </div>
      </RankHero>

      <el-card class="chart-card" shadow="hover">
        <template #header>
          <div class="card-header">
            <div class="header-left">
              <span class="card-title">下载王</span>
              <MaintenanceTag />
              <span class="card-hint">共 {{ records.length }} 天记录 · 当前展示 {{ filteredRecords.length }} 天</span>
            </div>
            <span class="card-note">已排除华为 / 系统应用 · 按当日新增下载计算</span>
          </div>
        </template>

        <div v-if="loading && !records.length" class="king-skeleton-grid" aria-hidden="true">
          <div v-for="i in 10" :key="`ks-${i}`" class="king-skeleton-card">
            <span class="king-sk-date"></span>
            <div class="king-sk-app">
              <span class="king-sk-icon"></span>
              <span class="king-sk-copy">
                <i></i>
                <i></i>
              </span>
            </div>
            <span class="king-sk-value"></span>
          </div>
        </div>

        <div v-else-if="monthGroups.length" class="daily-timeline">
          <section v-for="group in monthGroups" :key="group.month" class="month-group">
            <header class="month-head">
              <h3>{{ formatMonth(group.month) }}</h3>
              <span>{{ group.items.length }} 天</span>
              <i></i>
            </header>

            <div class="king-grid">
              <button
                v-for="item in group.items"
                :key="item.report_date"
                type="button"
                class="king-day-card"
                :class="{ 'is-latest': item.report_date === latestRecord?.report_date }"
                :title="`${item.report_date} · ${item.app_name} · ${item.pkg_name} · +${formatCount(item.daily_increment)}`"
                @click="openApp(item)"
              >
                <div class="day-card-top">
                  <div class="day-date">
                    <strong>{{ dayOf(item.report_date) }}</strong>
                    <span>{{ weekdayOf(item.report_date) }}</span>
                  </div>
                  <span v-if="item.report_date === latestRecord?.report_date" class="day-latest">最新</span>
                </div>

                <div class="day-app">
                  <span class="king-icon" :data-initial="initialOf(item.app_name)">
                    <img
                      v-if="item.icon_url"
                      :src="item.icon_url"
                      alt=""
                      loading="lazy"
                      @error="hideBrokenImage"
                    />
                  </span>
                  <span class="day-app-copy">
                    <strong
                      :title="item.app_name"
                      :class="{
                        'is-long': appNameLength(item.app_name) > 9,
                        'is-very-long': appNameLength(item.app_name) > 13,
                      }"
                    >
                      {{ item.app_name }}
                    </strong>
                  </span>
                </div>

                <div class="day-download">
                  <strong :aria-label="`+${formatCount(item.daily_increment)}`">
                    +{{ formatCountParts(item.daily_increment).number
                    }}<span
                      v-if="formatCountParts(item.daily_increment).unit"
                      class="download-unit"
                    >
                      {{ formatCountParts(item.daily_increment).unit }}
                    </span>
                  </strong>
                </div>
              </button>
            </div>
          </section>
        </div>

        <p v-else class="king-empty">暂无符合筛选条件的记录</p>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Calendar } from '@element-plus/icons-vue';
import RankHero from '../components/RankHero.vue';
import MaintenanceTag from '../components/MaintenanceTag.vue';
import { useLayoutStore } from '../stores/layout';
import { goBackOrHome } from '../utils/route-scroll';
import { getDailyDownloadKings, type DailyDownloadKing } from '../services/next-api';

defineOptions({ name: 'DailyKingsView' });

const router = useRouter();
const layoutStore = useLayoutStore();
const goHome = () => goBackOrHome(router);

const loading = ref(true);
const records = ref<DailyDownloadKing[]>([]);
const rangeDays = ref(90);
const selectedAppId = ref('');
const order = ref<'desc' | 'asc'>('desc');

const latestRecord = computed(() => records.value[records.value.length - 1] || null);

const appOptions = computed(() => {
  const map = new Map<string, { app_id: string; app_name: string; count: number }>();
  for (const item of records.value) {
    const prev = map.get(item.app_id);
    if (prev) prev.count += 1;
    else map.set(item.app_id, { app_id: item.app_id, app_name: item.app_name, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.app_name.localeCompare(b.app_name, 'zh-CN'));
});

const topLeader = computed(() => appOptions.value[0] || null);

const filteredRecords = computed(() => {
  const latest = latestRecord.value?.report_date;
  let startDate = '';
  if (latest && rangeDays.value > 0) {
    const date = new Date(`${latest}T00:00:00`);
    date.setDate(date.getDate() - rangeDays.value + 1);
    startDate = toDateKey(date);
  }
  const list = records.value.filter((item) => {
    if (startDate && item.report_date < startDate) return false;
    if (selectedAppId.value && item.app_id !== selectedAppId.value) return false;
    return true;
  });
  return order.value === 'desc' ? [...list].reverse() : list;
});

const monthGroups = computed(() => {
  const groups = new Map<string, DailyDownloadKing[]>();
  for (const item of filteredRecords.value) {
    const month = item.report_date.slice(0, 7);
    const list = groups.get(month);
    if (list) list.push(item);
    else groups.set(month, [item]);
  }
  return [...groups.entries()].map(([month, items]) => ({ month, items }));
});

const toDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatMonth = (month: string) => {
  const [year, value] = month.split('-');
  return `${year} 年 ${Number(value)} 月`;
};

const dayOf = (date: string) => date.slice(8, 10);

const weekdayOf = (date: string) => {
  const value = new Date(`${date}T00:00:00`);
  return Number.isNaN(value.getTime()) ? '' : `周${'日一二三四五六'[value.getDay()]}`;
};

const formatCountParts = (value: number) => {
  const n = Number(value) || 0;
  if (n >= 1e8) return { number: (n / 1e8).toFixed(1), unit: '亿' };
  if (n >= 1e4) return { number: (n / 1e4).toFixed(1), unit: '万' };
  return { number: n.toLocaleString('zh-CN'), unit: '' };
};

const formatCount = (value: number) => {
  const parts = formatCountParts(value);
  return `${parts.number}${parts.unit}`;
};

const initialOf = (name: string) => String(name || '?').trim().charAt(0) || '?';
const appNameLength = (name: string) => Array.from(String(name || '')).length;

const hideBrokenImage = (event: Event) => {
  const img = event.currentTarget as HTMLImageElement | null;
  if (img) img.style.display = 'none';
};

const fetchData = async () => {
  loading.value = true;
  try {
    const list = await getDailyDownloadKings();
    records.value = list;
    if (selectedAppId.value && !list.some((item) => item.app_id === selectedAppId.value)) {
      selectedAppId.value = '';
    }
  } catch (error) {
    console.error('Failed to fetch daily download kings:', error);
    records.value = [];
    ElMessage.error('下载王加载失败');
  } finally {
    loading.value = false;
  }
};

const openApp = (item: DailyDownloadKing) => {
  if (!item?.app_id) return;
  router.push({ path: '/dashboard', query: { app_id: item.app_id, title: item.app_name } });
};

onMounted(() => {
  layoutStore.setPageInfo('下载王', true, goHome);
  void fetchData();
});

onActivated(() => {
  layoutStore.setPageInfo('下载王', true, goHome);
});

onUnmounted(() => layoutStore.reset());
</script>

<style scoped>
.daily-kings-view {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}

.content {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.content > :deep(.chart-card) {
  margin-bottom: 0;
}

.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.header-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  min-width: 0;
}

.card-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.card-hint,
.card-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.daily-timeline {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.month-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.month-head h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.month-head span {
  color: var(--el-text-color-placeholder);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.month-head i {
  flex: 1;
  height: 1px;
  background: var(--el-border-color-lighter);
}

.king-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 12px;
}

.king-day-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 11px;
  min-width: 0;
  padding: 13px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.king-day-card:hover {
  border-color: var(--el-border-color);
  background: var(--el-fill-color-extra-light);
}

.king-day-card.is-latest {
  border-color: color-mix(in srgb, var(--el-color-primary) 28%, var(--el-border-color));
}

.day-card-top,
.day-app,
.day-download {
  display: flex;
  align-items: center;
}

.day-card-top {
  align-items: flex-start;
  justify-content: space-between;
}

.day-date {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.day-date strong {
  font-size: 20px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.day-date span {
  font-size: 10.5px;
  color: var(--el-text-color-secondary);
}

.day-latest {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding-top: 1px;
  color: var(--el-color-primary);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
}

.day-latest::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
}

.day-app {
  gap: 10px;
  min-width: 0;
}

.king-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  flex: none;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
}

.king-icon::before {
  content: attr(data-initial);
  font-size: 18px;
  font-weight: 700;
}

.king-icon img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.day-app-copy {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
}

.day-app-copy strong {
  display: block;
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.38;
  color: var(--el-text-color-primary);
}

.day-app-copy strong.is-long {
  font-size: 12px;
  letter-spacing: -0.01em;
}

.day-app-copy strong.is-very-long {
  font-size: 11px;
  letter-spacing: -0.02em;
}

.day-download {
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  margin-top: auto;
  padding-top: 9px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.day-download strong {
  font-size: 15.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}

.is-latest .day-download strong {
  color: var(--el-color-primary);
}

.download-unit {
  display: inline-block;
  margin-left: 1px;
  color: var(--el-text-color-placeholder);
  font-size: 0.65em;
  font-weight: 500;
  line-height: 1;
  transform: translateY(-0.55em);
}

.king-skeleton-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 12px;
}

.king-skeleton-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 132px;
  padding: 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
}

.king-sk-date,
.king-sk-icon,
.king-sk-copy i,
.king-sk-value {
  display: block;
  border-radius: 7px;
  background: var(--el-fill-color);
  animation: king-pulse 1.4s ease-in-out infinite;
}

.king-sk-date {
  width: 70px;
  height: 18px;
}

.king-sk-app {
  display: flex;
  align-items: center;
  gap: 10px;
}

.king-sk-icon {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  flex: none;
}

.king-sk-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 7px;
}

.king-sk-copy i:first-child {
  width: 70%;
  height: 13px;
}

.king-sk-copy i:last-child {
  width: 48%;
  height: 10px;
}

.king-sk-value {
  width: 82px;
  height: 16px;
  margin-top: auto;
}

@keyframes king-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

.king-empty {
  margin: 28px 0;
  text-align: center;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

@media (max-width: 768px) {
  .daily-kings-view {
    padding: 14px;
  }

  .content {
    gap: 14px;
  }

  .daily-timeline {
    gap: 18px;
  }

  .king-grid,
  .king-skeleton-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .king-day-card {
    display: grid;
    grid-template-areas:
      'top top'
      'icon download'
      'name name';
    grid-template-columns: auto minmax(0, 1fr);
    gap: 9px 10px;
    align-items: center;
    padding: 11px;
    border-radius: 12px;
  }

  .day-card-top {
    grid-area: top;
  }

  .day-date strong {
    font-size: 19px;
  }

  .day-app {
    display: contents;
  }

  .king-icon {
    grid-area: icon;
    width: 38px;
    height: 38px;
    border-radius: 10px;
  }

  .day-app-copy {
    grid-area: name;
    width: 100%;
    align-items: flex-start;
  }

  .day-app-copy strong {
    width: 100%;
    font-size: 12.5px;
    line-height: 1.35;
  }

  .day-app-copy strong.is-long {
    font-size: 11.5px;
  }

  .day-app-copy strong.is-very-long {
    font-size: 10.5px;
  }

  .king-sk-app {
    flex-direction: column;
    align-items: flex-start;
  }

  .day-download {
    grid-area: download;
    justify-self: end;
    justify-content: flex-end;
    margin-top: 0;
    padding: 0;
    border-top: 0;
    text-align: right;
  }

  .day-download strong {
    font-size: 14px;
  }

  .king-skeleton-card {
    display: grid;
    grid-template-areas:
      'date date'
      'icon value'
      'copy copy';
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px;
    align-items: center;
  }

  .king-sk-date {
    grid-area: date;
  }

  .king-sk-app {
    display: contents;
  }

  .king-sk-icon {
    grid-area: icon;
  }

  .king-sk-copy {
    grid-area: copy;
  }

  .king-sk-value {
    grid-area: value;
    justify-self: start;
    margin-top: 0;
  }

  .card-header {
    align-items: flex-start;
  }

  .card-note {
    width: 100%;
  }
}

</style>
