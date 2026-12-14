<template>
  <!--
    后台列表页加载骨架：全站已隐藏 loading 转圈，加载时用骨架占位。
    不带数据请求，纯占位，行高与 el-table 行近似，避免内容"闪"一下。
  -->
  <div class="admin-list-skeleton" :style="{ '--rows': rows }">
    <el-skeleton animated>
      <template #template>
        <div v-for="i in rows" :key="i" class="admin-list-skeleton-row">
          <el-skeleton-item variant="text" :style="{ width: cols[0] }" />
          <el-skeleton-item variant="text" :style="{ width: cols[1] }" />
          <el-skeleton-item variant="text" :style="{ width: cols[2] }" />
          <el-skeleton-item variant="text" :style="{ width: cols[3] }" />
        </div>
      </template>
    </el-skeleton>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 行数 */
    rows?: number;
    /** 每列宽度（百分比字符串），默认四列 */
    cols?: string[];
  }>(),
  {
    rows: 6,
    cols: () => ['18%', '30%', '20%', '14%']
  }
);
</script>

<style scoped>
.admin-list-skeleton {
  padding: 8px 2px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.admin-list-skeleton-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.admin-list-skeleton-row :deep(.el-skeleton__item) {
  height: 16px;
}

/* 窄屏：少显示一列，避免挤成一条 */
@media (max-width: 768px) {
  .admin-list-skeleton-row :deep(.el-skeleton__item:nth-child(4)) {
    display: none;
  }
}
</style>
