<template>
  <!-- 调试 bug 图标：表示「测试 / 排查」，作为「邀测」的菜单图标 -->
  <svg
    class="bug-icon"
    viewBox="0 0 24 24"
    fill="currentColor"
    width="1em"
    height="1em"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M20 8h-2.81c-.45-.78-1.07-1.45-1.82-1.95L17 4.4 15.6 3 13.74 4.86C13.17 4.74 12.59 4.68 12 4.68s-1.17.06-1.74.18L8.4 3 7 4.4l1.63 1.65C7.88 6.55 7.26 7.22 6.81 8H4v2h2.09c-.05.33-.09.66-.09 1v1H4v2h2v1c0 .34.04.67.09 1H4v2h2.81c1.04 1.79 2.97 3 5.19 3s4.15-1.21 5.19-3H20v-2h-2.09c.05-.33.09-.66.09-1v-1h2v-2h-2v-1c0-.34-.04-.67-.09-1H20V8zM14 14h-4v-2h4v2zm0-4h-4V8h4v2z"
    />
  </svg>
</template>

<script setup lang="ts">
defineOptions({ name: 'BugIcon' });
</script>

<style scoped>
.bug-icon {
  display: block;
  flex: 0 0 auto;
}
</style>
