<template>
  <span>{{ text }}</span>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';

/*
 * 每秒变化的文字单独成组件：
 * 之前「系统时间 / 后端运行时长」的 1 秒定时器放在 DashboardOverviewView 里，
 * 每秒都会把整个总览页（含实时日志、图表等子组件）重新渲染一遍，后台切页/滚动会发卡。
 * 拆出来之后每秒只重渲染这一个 span。
 */
const props = withDefaults(
  defineProps<{
    kind?: 'clock' | 'uptime';
    /** 后端给的运行时长基准（秒） */
    base?: number;
    /** 拿到基准时的本地时间戳（ms） */
    fetchedAt?: number;
  }>(),
  { kind: 'clock', base: 0, fetchedAt: 0 }
);

const formatUptime = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds || 0));
  if (total < 60) return `${total} 秒`;

  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);

  if (d > 0) return h > 0 ? `${d} 天 ${h} 小时` : `${d} 天`;
  if (h > 0) return m > 0 ? `${h} 小时 ${m} 分` : `${h} 小时`;
  return `${m} 分钟`;
};

const now = ref(Date.now());
let timer: number | null = null;

onMounted(() => {
  timer = window.setInterval(() => {
    now.value = Date.now();
  }, 1000);
});

onUnmounted(() => {
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
});

const text = computed(() => {
  if (props.kind === 'uptime') {
    const drift = props.fetchedAt ? Math.max(0, Math.floor((now.value - props.fetchedAt) / 1000)) : 0;
    return formatUptime(props.base + drift);
  }
  return new Date(now.value).toLocaleString('zh-CN', { hour12: false });
});
</script>
