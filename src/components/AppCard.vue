<template>
  <div class="app-card" @click="handleClick">
    <div class="app-icon-wrapper">
      <el-image 
        :src="app.icon_url || app.icon" 
        class="app-icon" 
        loading="lazy"
        fit="cover"
      >
        <template #error>
          <div class="icon-placeholder">
            <el-icon><Picture /></el-icon>
          </div>
        </template>
      </el-image>
    </div>
    
    <div class="app-info">
      <h3 class="app-name" :title="app.name">{{ app.name }}</h3>
      <p class="app-category" v-if="app.brief_desc || app.kind_name || app.category" :title="app.brief_desc || app.kind_name || app.category">
        {{ app.brief_desc || app.kind_name || app.category }}
      </p>
      <div class="app-meta">
        <span
          class="version"
          v-if="app.version || app.versionName || app.version_name"
          :title="app.version || app.versionName || app.version_name"
        >
          {{ app.version || app.versionName || app.version_name }}
        </span>
        <span class="downloads" v-if="app.down_count || app.download_count || app.download_count_str || app.down_count_desc">
          {{ downloadText }}次下载
        </span>
      </div>
    </div>

    <div v-if="rank !== undefined" class="app-rank-badge">
      {{ rank }}
    </div>
    
    <div class="time-badge" v-if="showTimeBadge && timeAgo">
      {{ timeAgo }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Picture } from '@element-plus/icons-vue';

const props = defineProps<{
  app: any;
  rank?: number;
  showTimeBadge?: boolean;
  timeField?: string;
}>();

const emit = defineEmits(['click']);

/** 下载量：原始数字太大（如 72133336），统一按 亿 / 万 压缩，已经是带单位的字符串就原样用 */
const downloadText = computed(() => {
  const raw =
    props.app?.down_count ??
    props.app?.download_count ??
    props.app?.download_count_str ??
    props.app?.down_count_desc;
  if (raw === null || raw === undefined || raw === '') return '';

  const normalized = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, ''));
  if (!Number.isFinite(normalized)) return String(raw);

  if (normalized >= 1e8) return `${(normalized / 1e8).toFixed(1).replace(/\.0$/, '')}亿`;
  if (normalized >= 1e4) return `${(normalized / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  return normalized.toLocaleString('zh-CN');
});

const timeAgo = computed(() => {
  const time =
    (props.timeField ? props.app?.[props.timeField] : null) ??
    props.app.release_date ??
    props.app.listed_at ??
    props.app.update_time ??
    props.app.created_at;
  if (!time) return '';
  
  // Handle timestamp robustly (string/number)
  let dateVal: number;
  if (typeof time === 'number') {
    dateVal = time;
  } else if (typeof time === 'string' && /^\d+$/.test(time)) {
    dateVal = parseInt(time, 10);
  } else {
    dateVal = new Date(time).getTime();
  }
  
  if (!dateVal || isNaN(dateVal)) return '';
  
  // If timestamp is in seconds (e.g., 10 digits), convert to ms
  if (dateVal < 10000000000) {
    dateVal *= 1000;
  }
  
  const date = new Date(dateVal);
  const now = new Date();
  
  // Calculate difference
  const diffMs = now.getTime() - date.getTime();
  
  // Handle future dates (if any clock skew or timezone confusion)
  // But generally diffMs should be positive for past events.
  
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  
  if (diffMinutes < 1) {
    return '刚刚';
  } else if (diffMinutes < 60) {
    return `${diffMinutes}分钟前`;
  } else if (diffHours < 24) {
    return `${diffHours}小时前`;
  } else if (diffDays < 30) {
    return `${diffDays}天前`;
  } else {
    // For older items, maybe show date? Or just "x months ago"
    // Keeping it simple as "x days ago" or format date
    return `${diffDays}天前`;
  }
});

const handleClick = () => {
  emit('click', props.app);
};
</script>

<style scoped>
.app-card {
  background: var(--el-bg-color);
  border-radius: 16px;
  padding: 14px;
  /* 内边距和边框计入高度：否则在网格里会被撑出行高、把行间距吃掉 */
  box-sizing: border-box;
  display: flex;
  flex-direction: row;
  align-items: center;
  text-align: left;
  cursor: pointer;
  border: 1px solid var(--el-border-color-lighter);
  transition: border-color 0.22s ease, box-shadow 0.22s ease;
}

.app-card:hover {
  border-color: var(--el-border-color);
  box-shadow: var(--card-shadow-hover);
}

.app-icon-wrapper {
  margin-bottom: 0;
  margin-right: 12px;
  width: 56px;
  height: 56px;
  border-radius: 14px;
  overflow: hidden;
  background: transparent;
  flex-shrink: 0;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.app-card:hover .app-icon-wrapper,
.app-card:active .app-icon-wrapper {
  box-shadow: 0 8px 16px -10px rgba(0, 0, 0, 0.4);
  transform: translateY(-1px) scale(1.04);
}

.app-card:active .app-icon-wrapper {
  box-shadow: 0 3px 8px -6px rgba(0, 0, 0, 0.35);
  transform: translateY(0) scale(0.97);
}

.app-icon {
  width: 100%;
  height: 100%;
}

.icon-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-secondary);
  font-size: 20px;
}

.app-info {
  flex: 1;
  width: auto;
  margin-bottom: 0;
  min-width: 0; /* Enable truncation */
  padding-right: 8px;
}

.app-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin: 0 0 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.4;
}

.app-category {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin: 0 0 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.4;
}

.app-meta {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  flex-wrap: nowrap;
  min-width: 0;
  overflow: hidden;
}

.downloads {
  white-space: nowrap;
  flex: 0 0 auto;
}

.version {
  display: block;
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 1.35;
  font-weight: 500;
  border: 1px solid var(--el-color-primary-light-8);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.time-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 500;
  margin-left: auto;
  white-space: nowrap;
  flex-shrink: 0;
  border: 1px solid var(--el-color-primary-light-8);
}

.app-rank-badge {
  display: none;
}

@media (max-width: 768px) {
  .app-rank-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    margin-left: 6px;
    border-radius: 999px;
    background: var(--el-color-primary-light-9);
    color: var(--el-color-primary);
    border: 1px solid var(--el-color-primary-light-7);
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    flex-shrink: 0;
  }
}

@media (max-width: 480px) {
  .app-rank-badge {
    width: 22px;
    height: 22px;
    margin-left: 4px;
    font-size: 10px;
  }
}
</style>
