<template>
  <el-card class="quick-entries-card" shadow="hover">
    <template #header>
      <div class="quick-card-header">
        <span class="card-title">{{ title || '快捷入口' }}</span>
      </div>
    </template>

    <div v-if="entries.length" class="quick-entries-grid">
      <button
        v-for="(entry, index) in entries"
        :key="`${entry.title}-${entry.url}`"
        type="button"
        class="quick-entry-item"
        :class="{ 'is-last-row': isLastGridRow(index) }"
        :title="entry.description || entry.title"
        @click="openQuickEntry(entry)"
      >
        <span class="quick-entry-icon">
          <QuickEntryIcon :name="entry.icon" />
        </span>
        <span class="quick-entry-copy">
          <strong>{{ entry.title }}</strong>
          <span v-if="entry.description">{{ entry.description }}</span>
        </span>
        <el-icon class="quick-entry-arrow"><ArrowRight /></el-icon>
      </button>
    </div>
    <div v-else class="quick-entries-empty">暂无快捷入口</div>
  </el-card>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ArrowRight } from '@element-plus/icons-vue';
import QuickEntryIcon from './QuickEntryIcon.vue';
import {
  normalizeQuickEntries,
  type QuickEntry,
} from '../utils/quick-entries';

defineOptions({ name: 'QuickEntriesCard' });

const props = withDefaults(
  defineProps<{
    entries?: QuickEntry[];
    title?: string;
  }>(),
  {
    entries: () => normalizeQuickEntries(null),
    title: '快捷入口',
  }
);

const router = useRouter();

const entries = computed(() => normalizeQuickEntries(props.entries));
const lastGridRowStart = computed(() => {
  const count = entries.value.length;
  return count - (count % 4 || Math.min(count, 4));
});
const isLastGridRow = (index: number) => index >= lastGridRowStart.value;

const openQuickEntry = async (entry: QuickEntry) => {
  const url = String(entry.url || '').trim();
  if (!url) return;
  if (/^https?:\/\//i.test(url)) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    await router.push(url.startsWith('/') ? url : `/${url}`);
  } catch {
    ElMessage.warning('跳转失败');
  }
};
</script>

<style scoped>
.quick-entries-card {
  border-radius: 16px;
  overflow: hidden;
}

.quick-entries-card :deep(.el-card__header) {
  padding: 14px 16px;
}

.quick-entries-card :deep(.el-card__body) {
  padding: 14px 16px;
}

.quick-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.card-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 16px;
  font-weight: 700;
}

.quick-entries-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px 12px;
}

.quick-entry-item {
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  min-width: 0;
  padding: 11px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: var(--el-bg-color);
  background-clip: padding-box;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.045),
    0 1px 2px rgba(0, 0, 0, 0.18);
  transition:
    border-color 0.16s ease,
    background-color 0.16s ease,
    transform 0.12s ease,
    box-shadow 0.12s ease;
}

.quick-entry-item:hover {
  border-color: var(--el-color-primary-light-5);
  background: var(--el-fill-color-extra-light);
}

.quick-entry-item:active {
  border-color: transparent;
  background: color-mix(in srgb, var(--el-color-primary) 9%, var(--el-bg-color));
  background-clip: border-box;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.22);
  transform: translateY(1px);
}

.quick-entry-item:active:focus-visible {
  outline: none;
}

.quick-entry-item:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.quick-entry-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  color: var(--el-color-primary);
  font-size: 19px;
  transition: transform 0.12s ease;
}

.quick-entry-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.quick-entry-copy strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-primary);
  font-size: 13px;
  font-weight: 650;
}

.quick-entry-copy span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
  font-size: 11px;
  line-height: 1.4;
}

.quick-entry-arrow {
  color: var(--el-text-color-placeholder);
  font-size: 13px;
  transition: color 0.16s ease, transform 0.16s ease;
}

.quick-entry-item:hover .quick-entry-arrow,
.quick-entry-item:focus-visible .quick-entry-arrow {
  color: var(--el-color-primary);
  transform: translateX(3px);
}

.quick-entry-item:active .quick-entry-icon {
  transform: scale(0.9);
}

.quick-entry-item:active .quick-entry-arrow {
  transform: translateX(4px) scale(0.94);
}

.quick-entries-empty {
  padding: 20px 0;
  color: var(--el-text-color-placeholder);
  font-size: 13px;
  text-align: center;
}

@media (max-width: 1100px) {
  .quick-entries-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .quick-entries-card :deep(.el-card__header) {
    padding: 12px 14px;
  }

  .quick-entries-card :deep(.el-card__body) {
    padding: 0;
  }

  .quick-entries-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0;
    overflow: hidden;
    border-bottom-right-radius: 15px;
    border-bottom-left-radius: 15px;
    clip-path: inset(0 round 0 0 15px 15px);
  }

  .quick-entry-item {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 7px;
    min-height: 84px;
    padding: 14px 4px;
    border: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
    border-radius: 0;
    background: color-mix(in srgb, var(--el-fill-color-extra-light) 72%, transparent);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.03);
    text-align: center;
  }

  .quick-entry-item:hover {
    border-color: transparent;
    border-bottom-color: var(--el-border-color-lighter);
    background: color-mix(in srgb, var(--el-fill-color-extra-light) 72%, transparent);
  }

  .quick-entry-item:active {
    border-color: transparent;
    border-bottom-color: var(--el-border-color-lighter);
    background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
    box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.16);
    transform: none;
  }

  .quick-entry-item.is-last-row:active {
    border-bottom-color: transparent;
  }

  .quick-entry-item:active .quick-entry-copy {
    transform: translateY(1px);
  }

  .quick-entry-item:not(:nth-child(4n))::after {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 1px;
    background: var(--el-border-color-lighter);
    content: '';
  }

  .quick-entry-item.is-last-row {
    border-bottom-color: transparent;
  }

  .quick-entry-item.is-last-row:nth-child(4n + 1) {
    border-bottom-left-radius: 15px;
  }

  .quick-entry-item.is-last-row:nth-child(4n) {
    border-bottom-right-radius: 15px;
  }

  .quick-entry-item.is-last-row:hover {
    border-bottom-color: transparent;
  }

  .quick-entry-item:focus-visible {
    outline-offset: -2px;
  }

  .quick-entry-icon {
    width: 36px;
    height: 36px;
    font-size: 24px;
  }

  .quick-entry-copy {
    align-items: center;
    width: 100%;
    transition: transform 0.12s ease;
  }

  .quick-entry-copy strong {
    width: 100%;
    font-size: 12px;
    text-align: center;
  }

  .quick-entry-copy span {
    display: none;
  }

  .quick-entry-arrow {
    display: none;
  }
}

@media (max-width: 360px) {
  .quick-entry-icon {
    width: 32px;
    height: 32px;
    font-size: 21px;
  }

  .quick-entry-copy strong {
    font-size: 11px;
  }
}
</style>
