import { computed, ref, watch } from 'vue';

/**
 * 站点维护状态，两个来源：
 *  - 自动：上游（应用市场数据服务）请求连续返回 5xx 时临时标记，任一次成功即恢复；
 *  - 手动：后台「维护模式」开关（存 system_settings，公开接口 /api/settings/maintenance）。
 */
export const isUpstreamMaintenance = ref(false);
export const isManualMaintenance = ref(false);

/** 任一来源为真即视为维护中 */
export const isMaintenance = computed(() => isManualMaintenance.value || isUpstreamMaintenance.value);

const UPSTREAM_FAILURE_THRESHOLD = 3;
const NON_MAINTENANCE_CODES = new Set(['proxy_busy', 'upstream_timeout']);
let consecutiveUpstreamFailures = 0;

/**
 * 维护结束的「纪元」。每次从维护中恢复就 +1，
 * App.vue 把它拼进 router-view 的 key，让当前页面重新挂载、重新拉数据。
 */
export const maintenanceEpoch = ref(0);

watch(isMaintenance, (on, was) => {
  if (was === true && on === false) maintenanceEpoch.value += 1;
});

export const noteUpstreamSuccess = () => {
  consecutiveUpstreamFailures = 0;
  isUpstreamMaintenance.value = false;
};

export const noteUpstreamFailure = (status?: number, code?: string) => {
  if (code && NON_MAINTENANCE_CODES.has(code)) return;
  // 只有服务端错误（5xx）才判定为上游异常；网络错误更可能是访客自身网络
  if (typeof status !== 'number' || status < 500) return;
  consecutiveUpstreamFailures += 1;
  if (consecutiveUpstreamFailures >= UPSTREAM_FAILURE_THRESHOLD) {
    isUpstreamMaintenance.value = true;
  }
};

/** 读取后台手动维护开关 */
export const loadMaintenanceStatus = async () => {
  try {
    const res = await fetch('/api/settings/maintenance', { headers: { Accept: 'application/json' } });
    if (!res.ok) return;
    const data = await res.json();
    isManualMaintenance.value = !!data?.enabled;
  } catch {
    /* 读不到就按未开启处理 */
  }
};
