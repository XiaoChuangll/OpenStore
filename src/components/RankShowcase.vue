<template>
  <!--
    榜单展示组件：前三名做成「领奖台」，其余做成紧凑列表。
    用于口碑榜 / 评分榜这类按单一指标排行的榜单。
  -->
  <div v-loading="loading && rows.length > 0" class="rank-showcase">
    <!-- 加载中：骨架；已有数据时再用遮罩刷新 -->
    <div v-if="loading && !rows.length" class="rs-skeleton-list">
      <el-skeleton v-for="i in 6" :key="`rs-sk-${i}`" animated>
        <template #template>
          <div class="rs-skeleton">
            <el-skeleton-item variant="circle" class="rs-skeleton-icon" />
            <el-skeleton-item variant="text" class="rs-skeleton-name" />
            <el-skeleton-item variant="text" class="rs-skeleton-bar" />
            <el-skeleton-item variant="text" class="rs-skeleton-value" />
          </div>
        </template>
      </el-skeleton>
    </div>
    <!-- 前三名领奖台：银 1 2 3 的视觉顺序 = 2 金 1 铜 3 -->
    <div v-if="top3.length" class="podium">
      <button
        v-for="slot in podiumSlots"
        :key="slot.index"
        type="button"
        class="podium-item"
        :class="`is-rank-${slot.index}`"
        @click="emit('select', slot.row)"
      >
        <span class="podium-rank-badge">{{ slot.index }}</span>
        <span class="podium-icon" :style="slot.row.iconColor ? { background: slot.row.iconColor } : undefined">
          <img v-if="slot.row.icon" :src="slot.row.icon" alt="" loading="lazy" />
          <el-icon v-else-if="slot.row.iconComponent"><component :is="slot.row.iconComponent" /></el-icon>
          <span v-else-if="slot.row.iconText" class="icon-letter">{{ slot.row.iconText }}</span>
          <span v-else class="podium-icon-fallback">{{ slot.row.name.slice(0, 1) }}</span>
        </span>
        <span class="podium-name" :title="slot.row.name">{{ slot.row.name }}</span>
        <span class="podium-value">{{ slot.row.valueText || formatValue(slot.row.value) }}</span>
        <span v-if="slot.row.sub" class="podium-sub">{{ slot.row.sub }}</span>
      </button>
    </div>

    <!-- 其余榜单 -->
    <ol v-if="rest.length" class="rank-list">
      <li
        v-for="(row, i) in rest"
        :key="row.key"
        class="rank-row"
        @click="emit('select', row)"
      >
        <span class="rank-index">{{ i + 4 }}</span>
        <span class="rank-icon" :style="row.iconColor ? { background: row.iconColor } : undefined">
          <img v-if="row.icon" :src="row.icon" alt="" loading="lazy" />
          <el-icon v-else-if="row.iconComponent"><component :is="row.iconComponent" /></el-icon>
          <span v-else-if="row.iconText" class="icon-letter">{{ row.iconText }}</span>
        </span>
        <span class="rank-name" :title="row.name">{{ row.name }}</span>
        <span v-if="row.sub" class="rank-sub" :title="row.sub">{{ row.sub }}</span>
        <span class="rank-bar"><i :class="`is-${tone}`" :style="{ width: barWidth(row.value) }"></i></span>
        <span class="rank-value">{{ row.valueText || formatValue(row.value) }}</span>
      </li>
    </ol>

    <p v-if="!loading && !rows.length" class="rank-empty">暂无数据</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

export interface ShowcaseRow {
  key: string | number;
  name: string;
  /** 图标图片 URL */
  icon?: string;
  /** 图标组件（没有图片时用，比如开发者用 User） */
  iconComponent?: any;
  /** 字母头像文本（无图片时用，如开发者名首字） */
  iconText?: string;
  /** 字母头像底色 */
  iconColor?: string;
  /** 用于条形与默认数值的度量 */
  value: number;
  /** 展示用数值文本（含单位 / 星级）；缺省用 value 格式化 */
  valueText?: string;
  /** 次要信息（分类 / 评价数 / 单位） */
  sub?: string;
  app_id?: string;
  pkg_name?: string;
}

const props = withDefaults(
  defineProps<{
    rows: ShowcaseRow[];
    loading?: boolean;
    tone?: 'primary' | 'success' | 'warning' | 'danger';
  }>(),
  { loading: false, tone: 'primary' }
);

const emit = defineEmits<{ (e: 'select', row: ShowcaseRow): void }>();

const top3 = computed(() => props.rows.slice(0, 3));
const rest = computed(() => props.rows.slice(3));

/** 领奖台视觉顺序：第 2 名在左、第 1 名居中、第 3 名在右 */
const podiumSlots = computed(() =>
  (
    [
      { index: 2, row: top3.value[1] },
      { index: 1, row: top3.value[0] },
      { index: 3, row: top3.value[2] },
    ] as Array<{ index: number; row: ShowcaseRow | undefined }>
  ).filter((slot): slot is { index: number; row: ShowcaseRow } => !!slot.row)
);

const formatValue = (value: number) => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};

const barWidth = (value: number) => {
  const values = rest.value.map((row) => Number(row.value) || 0);
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  if (!Number.isFinite(max) || max <= min) return '100%';
  const ratio = ((Number(value) || 0) - min) / (max - min);
  return `${Math.round(12 + ratio * 88)}%`;
};
</script>

<style scoped>
.rank-showcase {
  min-height: 120px;
}

/* 加载骨架：一行一个占位，避免出现转圈遮罩 */
.rs-skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0;
}

.rs-skeleton {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rs-skeleton-icon {
  width: 28px !important;
  height: 28px !important;
  flex-shrink: 0;
}

.rs-skeleton-name {
  width: 28% !important;
  height: 14px !important;
  flex-shrink: 0;
}

.rs-skeleton-bar {
  flex: 1;
  height: 8px !important;
}

.rs-skeleton-value {
  width: 56px !important;
  height: 14px !important;
  flex-shrink: 0;
}

/* ===================== 前三名领奖台 ===================== */
.podium {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 4px 0 8px;
}

.podium-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-fill-color-lighter);
  cursor: pointer;
  text-align: center;
  transition: border-color 0.18s ease, background 0.18s ease;
}

.podium-item:hover {
  border-color: var(--el-border-color);
  background: var(--el-fill-color);
}

/* 第一名居中略微抬高，视觉更突出；用纯色浅底 + 细边框，不再做渐变和彩色投影 */
.podium-item.is-rank-1 {
  transform: translateY(-6px);
  border-color: color-mix(in srgb, var(--el-color-warning) 40%, var(--el-border-color));
  background: color-mix(in srgb, var(--el-color-warning) 7%, var(--el-bg-color));
}

.podium-rank-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
}

.is-rank-1 .podium-rank-badge { background: var(--el-color-warning); }
.is-rank-2 .podium-rank-badge { background: var(--el-color-info); }
.is-rank-3 .podium-rank-badge { background: var(--el-color-warning-dark-2); }

.podium-icon {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 22px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}

.podium-icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.podium-icon-fallback {
  font-weight: 700;
  font-size: 22px;
  color: var(--el-color-primary);
}

.icon-letter {
  font-weight: 700;
  color: #fff;
  line-height: 1;
}

.podium-name {
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.podium-value {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.5px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}

.is-rank-1 .podium-value { color: #f59e0b; }

.podium-sub {
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

/* ===================== 其余榜单列表 ===================== */
.rank-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.rank-row {
  display: grid;
  grid-template-columns: 26px 30px minmax(100px, 1fr) minmax(90px, 0.9fr) minmax(60px, 0.9fr) 90px;
  gap: 10px;
  align-items: center;
  padding: 7px 10px;
  border-radius: 9px;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.rank-row:hover {
  background-color: var(--el-fill-color-light);
}

.rank-index {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  text-align: center;
  color: var(--el-text-color-placeholder);
}

.rank-icon {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--el-fill-color);
  color: var(--el-text-color-secondary);
  font-size: 15px;
}

.rank-icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.rank-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.rank-sub {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 11.5px;
  color: var(--el-text-color-secondary);
}

.rank-bar {
  display: block;
  height: 7px;
  border-radius: 4px;
  overflow: hidden;
  background-color: var(--el-fill-color);
}

.rank-bar > i {
  display: block;
  height: 100%;
  border-radius: 4px;
  transition: width 0.35s ease;
}

.rank-bar > i.is-primary {
  background: var(--el-color-primary);
}
.rank-bar > i.is-success {
  background: var(--el-color-success);
}
.rank-bar > i.is-warning {
  background: var(--el-color-warning);
}
.rank-bar > i.is-danger {
  background: var(--el-color-danger);
}

.rank-value {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.rank-empty {
  margin: 24px 0;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

/* 窄屏：领奖台仍三列，列表两行折叠 */
@media (max-width: 768px) {
  .podium {
    align-items: stretch;
    gap: 6px;
  }

  .podium-item {
    gap: 4px;
    padding: 14px 5px 10px;
  }

  .podium-item.is-rank-1 {
    transform: translateY(-4px);
  }

  .podium-rank-badge {
    top: 6px;
    left: 6px;
    width: 18px;
    height: 18px;
    font-size: 10px;
  }

  .podium-icon {
    width: 44px;
    height: 44px;
    border-radius: 11px;
  }

  .podium-name {
    display: -webkit-box;
    min-height: 30px;
    white-space: normal;
    line-height: 15px;
    font-size: 12px;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .podium-value {
    font-size: 16px;
  }

  .podium-sub {
    display: none;
  }

  .rank-row {
    grid-template-columns: 22px 26px minmax(0, 1fr) 76px;
    grid-template-areas:
      'idx icon name value'
      '.   .    sub  bar';
    row-gap: 4px;
    column-gap: 8px;
    padding: 8px 6px;
  }

  .rank-index { grid-area: idx; }
  .rank-icon { grid-area: icon; width: 26px; height: 26px; }
  .rank-name { grid-area: name; }
  .rank-sub { grid-area: sub; }
  .rank-bar { grid-area: bar; }
  .rank-value { grid-area: value; }
}
</style>
