import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

/**
 * 系统状态实时流（/api/v0/sync_status/stream）的共享数据源。
 *
 * 首页的「系统状态监控」卡片和侧栏底部的紧凑状态条都读这一份，避免各开一条 SSE。
 * start() / stop() 做了引用计数：谁在用谁计数，最后一个用完才真正断开，
 * 所以侧栏小部件（只要在前台就一直挂着）能让这条流常驻。
 */
export interface SyncStatus {
  nextSyncTime: string;
  lastSyncDuration: string;
  insertedCount: number;
  processedCount: number;
  failedCount: number;
  skippedCount: number;
  isSyncing: boolean;
  totalExpected: number;
  remainingTime: string;
  percentage: number;
  elapsedTimeConcise: string;
}

const formatDuration = (secs: number) => {
  if (!secs && secs !== 0) return '--';
  const minutes = Math.floor(secs / 60);
  const seconds = secs % 60;
  return `${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
};

const formatDurationConcise = (secs: number) => {
  if (!secs && secs !== 0) return '00:00';
  const minutes = Math.floor(secs / 60);
  const seconds = secs % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export const useSystemStatusStore = defineStore('systemStatus', () => {
  const isStreamConnected = ref(false);
  const isStreamConnecting = ref(true);
  const lastStreamMessage = ref('');
  const syncStatus = ref<SyncStatus | null>(null);
  const retryCount = ref(0);
  const nextSyncSeconds = ref(0);
  const isSyncingActive = ref(false);

  let eventSource: EventSource | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let countdownInterval: ReturnType<typeof setInterval> | null = null;
  let consumers = 0;

  const isSystemOnline = computed(() => isStreamConnected.value || !retryCount.value);

  const displayNextSyncTime = computed(() => {
    if (isSyncingActive.value) return '正在同步中...';
    return formatDuration(nextSyncSeconds.value);
  });

  const streamStatusText = computed(() => {
    if (isSyncingActive.value) return '正在同步中';
    if (isStreamConnected.value) return '实时同步';
    if (isStreamConnecting.value) return '正在连接...';
    return '未连接';
  });

  const handleMessage = (event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      const nextSyncSecs = data.next_sync_countdown?.secs || 0;

      nextSyncSeconds.value = nextSyncSecs;
      isSyncingActive.value = nextSyncSecs === 0;

      const elapsedSecs = data.elapsed_time?.secs || 0;

      let processed = Number(data.total_processed || 0);
      let totalExpected = Number(data.total_expected || data.total_count || data.total_apps || 0);

      if (Array.isArray(data.progress) && data.progress.length >= 2) {
        processed = Number(data.progress[0]);
        totalExpected = Number(data.progress[1]);
      }

      let percentage = 0;
      let remainingTime = '--:--';

      if (totalExpected > 0) {
        percentage = Math.min(Math.round((processed / totalExpected) * 100), 100);
        if (processed > 0 && elapsedSecs > 0) {
          const rate = processed / elapsedSecs;
          const remainingCount = totalExpected - processed;
          if (remainingCount > 0) {
            remainingTime = formatDurationConcise(Math.floor(remainingCount / rate));
          } else {
            remainingTime = '00:00';
          }
        }
      }

      syncStatus.value = {
        nextSyncTime: displayNextSyncTime.value,
        lastSyncDuration: formatDuration(elapsedSecs),
        insertedCount: Number(data.total_inserted || 0),
        processedCount: processed,
        failedCount: Number(data.total_failed || 0),
        skippedCount: Number(data.total_skipped || 0),
        isSyncing: isSyncingActive.value,
        totalExpected,
        remainingTime,
        percentage,
        elapsedTimeConcise: formatDurationConcise(elapsedSecs),
      };
      lastStreamMessage.value = '';
    } catch (e) {
      lastStreamMessage.value = String(event.data);
      console.warn('Failed to parse stream data:', e);
    }
  };

  const connectStream = () => {
    if (eventSource) eventSource.close();

    isStreamConnecting.value = true;
    eventSource = new EventSource('/api/v0/sync_status/stream');

    if (!countdownInterval) {
      countdownInterval = setInterval(() => {
        if (nextSyncSeconds.value > 0) nextSyncSeconds.value--;
        if (syncStatus.value) {
          syncStatus.value.nextSyncTime = displayNextSyncTime.value;
          syncStatus.value.isSyncing = isSyncingActive.value;
        }
      }, 1000);
    }

    eventSource.onmessage = handleMessage;
    eventSource.addEventListener('sync_status', handleMessage);

    eventSource.onopen = () => {
      isStreamConnected.value = true;
      isStreamConnecting.value = false;
      retryCount.value = 0;
      console.log('[SystemStatus] Stream connected');
    };

    eventSource.onerror = () => {
      isStreamConnected.value = false;
      isStreamConnecting.value = false;
      eventSource?.close();

      retryCount.value++;
      const timeout = Math.min(5000 * retryCount.value, 30000);
      console.log(`[SystemStatus] Retrying in ${timeout}ms...`);

      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        connectStream();
      }, timeout);
    };
  };

  const stopStream = () => {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    isStreamConnected.value = false;
    isStreamConnecting.value = false;
  };

  /** 计数 +1，第一个消费者进来时才真正连流 */
  const start = () => {
    consumers += 1;
    if (consumers === 1) {
      retryCount.value = 0;
      connectStream();
    }
  };

  /** 计数 -1，没人用了才断开 */
  const stop = () => {
    consumers = Math.max(0, consumers - 1);
    if (consumers === 0) stopStream();
  };

  return {
    syncStatus,
    isSystemOnline,
    isStreamConnected,
    isStreamConnecting,
    displayNextSyncTime,
    streamStatusText,
    lastStreamMessage,
    start,
    stop,
  };
});
