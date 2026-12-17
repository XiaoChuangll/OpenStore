<template>
  <!-- 横向排名条列表 -->
  <div class="rank-bar-list">
    <!-- 加载中：骨架；已有数据时再用遮罩刷新 -->
    <div v-if="loading && !sortedRows.length" class="rb-skeleton-list">
      <el-skeleton v-for="i in 8" :key="`rb-sk-${i}`" animated>
        <template #template>
          <div class="rb-skeleton">
            <el-skeleton-item variant="circle" class="rb-skeleton-icon" />
            <el-skeleton-item variant="text" class="rb-skeleton-name" />
            <el-skeleton-item variant="text" class="rb-skeleton-bar" />
            <el-skeleton-item variant="text" class="rb-skeleton-value" />
          </div>
        </template>
      </el-skeleton>
    </div>
    <ol v-else class="rb-list" v-loading="loading">
      <li
        v-for="(row, index) in sortedRows"
        :key="row.key"
        class="rb-row"
        :class="{ 'no-index': !showIndex }"
        @click="emit('select', row)"
      >
        <span v-if="showIndex" class="rb-index">{{ String(index + 1).padStart(2, '0') }}</span>
        <!-- 分类榜这类没有图片的榜单直接给图标组件（和 /apps 分类页同一套图标） -->
        <el-icon v-if="row.iconComponent" class="rb-icon rb-icon-glyph">
          <component :is="row.iconComponent" />
        </el-icon>
        <img
          v-else-if="row.icon"
          class="rb-icon"
          :src="row.icon"
          alt=""
          loading="lazy"
          @error="(e: any) => { e.target.style.visibility = 'hidden'; }"
        />
        <span v-else class="rb-icon is-empty"></span>

        <span class="rb-name" :title="row.name">{{ row.name }}</span>

        <span class="rb-bar">
          <i :class="`is-${tone}`" :style="{ width: barWidthOf(row.value) }"></i>
        </span>

        <span class="rb-value">{{ row.valueText || formatCount(row.value) }}</span>
        <span v-if="row.sub" class="rb-sub" :title="row.sub">{{ row.sub }}</span>
      </li>
    </ol>
    <p v-if="!loading && !sortedRows.length" class="rb-empty">暂无数据</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

export interface RankBarRow {
  key: string | number;
  name: string;
  icon?: string;
  /** 图标组件：优先于 icon（icon 是图片 URL，这个是组件，用于分类这种没有图标的条目） */
  iconComponent?: any;
  value: number;
  /** 右侧小字：通常是"另一个指标"，比如总量模式下显示 +增量 */
  sub?: string;
  /** 右侧主数值的自定义展示文本；缺省按 value 自动格式化 */
  valueText?: string;
  app_id?: string;
  pkg_name?: string;
}

const props = withDefaults(
  defineProps<{
    rows: RankBarRow[];
    /** 条形配色：总量=primary、增量=success、其它指标可传 warning/danger */
    tone?: 'primary' | 'success' | 'warning' | 'danger';
    loading?: boolean;
    /** desc=按数值排名（榜单）；none=保持传入顺序（时间序列） */
    sort?: 'desc' | 'none';
    /** 是否显示左侧序号；时间序列用日期当标题时就不需要序号 */
    showIndex?: boolean;
  }>(),
  { tone: 'primary', loading: false, sort: 'desc', showIndex: true }
);

const emit = defineEmits<{ (e: 'select', row: RankBarRow): void }>();

const sortedRows = computed(() =>
  props.sort === 'none' ? props.rows : [...props.rows].sort((a, b) => b.value - a.value)
);

// 相对映射条形宽度。
const barWidthOf = (value: number) => {
  const values = sortedRows.value.map((row) => Number(row.value) || 0);
  const max = Math.max(...values, 0);
  const min = Math.min(...values, 0);
  if (!Number.isFinite(max) || max <= min) return '100%';
  const ratio = ((Number(value) || 0) - min) / (max - min);
  return `${Math.round(12 + ratio * 88)}%`;
};

/** 下载量按 万 / 亿 折算，读起来比 84709000 直观 */
const formatCount = (value: number) => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (Math.abs(n) >= 1e4) return `${(n / 1e4).toFixed(1)}万`;
  return n.toLocaleString('zh-CN');
};
</script>

<style scoped>
.rank-bar-list {
  min-height: 120px;
}

.rb-skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 0;
}

.rb-skeleton {
  display: flex;
  align-items: center;
  gap: 12px;
}

.rb-skeleton-icon {
  width: 24px !important;
  height: 24px !important;
  flex-shrink: 0;
}

.rb-skeleton-name {
  width: 30% !important;
  height: 14px !important;
  flex-shrink: 0;
}

.rb-skeleton-bar {
  flex: 1;
  height: 8px !important;
}

.rb-skeleton-value {
  width: 56px !important;
  height: 14px !important;
  flex-shrink: 0;
}

.rb-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.rb-row {
  display: grid;
  align-items: center;
  /* 固定列宽保证各行对齐 */
  grid-template-columns: 26px 22px minmax(84px, 1fr) minmax(60px, 1.2fr) 84px clamp(140px, 18vw, 240px);
  gap: 8px;
  padding: 6px 8px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

/* 无序号时移除序号列 */
.rb-row.no-index {
  grid-template-columns: 22px minmax(84px, 1fr) minmax(60px, 1.2fr) 84px clamp(140px, 18vw, 240px);
}

.rb-row:hover {
  background-color: var(--el-fill-color-light);
}

.rb-index {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-placeholder);
}

.rb-icon {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  object-fit: cover;
  background-color: var(--el-fill-color);
}

.rb-icon.is-empty {
  display: inline-block;
}

/* 图标组件版：没有图片，用分类图标 + 一层淡底，和分类页的图标观感一致 */
.rb-icon-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: var(--el-color-primary);
}

.rb-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  color: var(--el-text-color-primary);
}

.rb-bar {
  display: block;
  height: 8px;
  border-radius: 4px;
  overflow: hidden;
  background-color: var(--el-fill-color);
}

.rb-bar > i {
  display: block;
  height: 100%;
  border-radius: 4px;
  transition: width 0.35s ease;
}

.rb-bar > i.is-primary {
  background: var(--el-color-primary);
}

.rb-bar > i.is-success {
  background: var(--el-color-success);
}

.rb-bar > i.is-warning {
  background: var(--el-color-warning);
}

.rb-bar > i.is-danger {
  background: var(--el-color-danger);
}

.rb-value {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.rb-sub {
  min-width: 62px;
  overflow: hidden;
  text-align: right;
  text-overflow: ellipsis;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.rb-empty {
  margin: 24px 0;
  text-align: center;
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

@media (max-width: 768px) {
  .rb-row {
    grid-template-columns: 24px 20px minmax(0, 1fr) auto;
    grid-template-areas:
      'idx icon name value'
      '.   .    bar  bar'
      '.   .    sub  sub';
    row-gap: 4px;
    column-gap: 8px;
    padding: 8px 6px;
  }

  .rb-row.no-index {
    grid-template-columns: 20px minmax(0, 1fr) auto;
    grid-template-areas:
      'icon name value'
      '.    bar  bar'
      '.    sub  sub';
  }

  .rb-index { grid-area: idx; }
  .rb-icon { grid-area: icon; width: 20px; height: 20px; }
  .rb-name { grid-area: name; }
  .rb-bar { grid-area: bar; }
  .rb-value { grid-area: value; }
  .rb-sub {
    grid-area: sub;
    min-width: 0;
    text-align: left;
  }
}
</style>
