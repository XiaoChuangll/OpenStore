import axios, { type AxiosRequestConfig } from 'axios';
import { ref, watch } from 'vue';
import { translateAppsListCall } from './upstream-compat';
import {
  isMaintenance,
  isManualMaintenance,
  isUpstreamMaintenance,
  noteUpstreamFailure,
  noteUpstreamSuccess
} from './upstream-status';

interface CacheItem<T> {
  data: T;
  timestamp: number;
}

/** 列表 / 榜单的缓存时长：够新，又能挡掉重复请求 */
const LIST_TTL_MS = 45_000;

interface HmApiClientConfig {
  baseUrl: string;
  /** 可选的备用线路；留空即只走主线路，不做任何降级（默认） */
  fallbackUrl?: string;
}

/**
 * HarmonyOS 应用市场 API 客户端：本站代理优先，按路径缓存 + 并发去重。
 * 降级默认关闭（要启用配 VITE_API_FALLBACK），否则被封后前端会静默直连上游。
 */
class HmApiClient {
  private primaryBaseUrl: string;
  private fallbackUrl: string;
  private cache: Map<string, CacheItem<any>> = new Map();
  private inFlight: Map<string, Promise<any>> = new Map();

  /** 主线路最近一次失败时间；冷却期内先走备用线路，冷却结束再试主线路 */
  private primaryFailedAt = 0;
  private static readonly PRIMARY_COOLDOWN_MS = 60 * 1000;

  /** 自动检测到上游异常后，每 30s 才放一个探测请求，其余快速失败 */
  private lastProbeAt = 0;
  private static readonly MAINTENANCE_PROBE_MS = 30 * 1000;

  /** 维护中是否直接快速失败（不打上游，避免每个请求都等超时） */
  private shouldShortCircuitForMaintenance(): boolean {
    // 后台手动开启维护：完全不请求上游
    if (isManualMaintenance.value) return true;
    // 自动检测到上游异常：保留低频探测，便于自动恢复
    if (!isUpstreamMaintenance.value) return false;
    if (Date.now() - this.lastProbeAt < HmApiClient.MAINTENANCE_PROBE_MS) return true;
    this.lastProbeAt = Date.now();
    return false;
  }

  public isLoading = ref(false);
  private activeRequestCount = 0;

  constructor(config: HmApiClientConfig) {
    this.primaryBaseUrl = config.baseUrl;
    // 没配备用线路时两者相同 —— getBaseCandidates 只返回一个候选，等于完全不降级
    this.fallbackUrl = String(config.fallbackUrl || '').trim() || config.baseUrl;
  }

  /** 按优先级返回本次请求要尝试的线路 */
  private getBaseCandidates(): string[] {
    if (this.primaryBaseUrl === this.fallbackUrl) return [this.primaryBaseUrl];

    const primaryCoolingDown = Date.now() - this.primaryFailedAt < HmApiClient.PRIMARY_COOLDOWN_MS;
    return primaryCoolingDown
      ? [this.fallbackUrl, this.primaryBaseUrl]
      : [this.primaryBaseUrl, this.fallbackUrl];
  }

  /** 记录主线路健康状态：成功即解除冷却，失败则开始冷却 */
  private recordPrimaryResult(baseUrl: string, ok: boolean) {
    if (baseUrl !== this.primaryBaseUrl) return;
    this.primaryFailedAt = ok ? 0 : Date.now();
  }

  /** 依次尝试候选线路，全部失败时抛出最后一个错误 */
  private async sendWithFailover<T>(
    label: string,
    send: (baseUrl: string) => Promise<{ data: T }>
  ): Promise<T> {
    // 维护中：不请求上游、也不结束 loading —— 所有卡片保持骨架，等维护结束再重新拉取
    if (this.shouldShortCircuitForMaintenance()) {
      return new Promise<T>(() => {});
    }

    const candidates = this.getBaseCandidates();
    let lastError: unknown;

    for (let i = 0; i < candidates.length; i++) {
      const baseUrl = candidates[i];
      try {
        const response = await send(baseUrl);
        this.recordPrimaryResult(baseUrl, true);
        noteUpstreamSuccess();
        return response.data;
      } catch (error) {
        lastError = error;
        this.recordPrimaryResult(baseUrl, false);

        const nextBaseUrl = candidates[i + 1];
        if (nextBaseUrl) {
          console.warn(`[HmApi] Request to ${baseUrl}${label} failed, trying fallback ${nextBaseUrl}...`);
        }
      }
    }

    // 所有线路都失败：5xx 视为上游维护中，全局提示条据此展示
    const failureResponse = (lastError as { response?: { status?: number; data?: { code?: string } } })
      ?.response;
    noteUpstreamFailure(failureResponse?.status, failureResponse?.data?.code);
    console.error(`[HmApi] All endpoints failed for ${label}`, lastError);
    throw lastError;
  }

  private getCacheKey(path: string, params?: any): string {
    const queryString = params
      ? Object.entries(params)
          .filter(([_, v]) => v !== undefined && v !== null)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, v]) => `${k}=${String(v)}`)
          .join('&')
      : '';
    return `${path}?${queryString}`;
  }

  private startRequest() {
    this.activeRequestCount++;
    this.isLoading.value = true;
  }

  private endRequest() {
    this.activeRequestCount--;
    if (this.activeRequestCount <= 0) {
      this.activeRequestCount = 0;
      this.isLoading.value = false;
    }
  }

  /** 缓存时长（毫秒）：列表 / 榜单 45s，行情 2min，图表 5min，其余不缓存 */
  private guessTtlMs(path: string): number {
    if (path.includes('market_info')) return 120000; // 2 mins
    if (path.includes('charts/')) return 300000; // 5 mins
    // 注：/rankings/top-downloads 已在上游 0.9.0 移除，不再需要缓存规则
    // 列表 / 榜单：应用列表、按条件查询的应用集、各类榜单
    if (path.includes('apps/list')) return LIST_TTL_MS;
    if (path.includes('apps/query')) return LIST_TTL_MS;
    if (path.includes('rankings/')) return LIST_TTL_MS;
    return 0; // 默认不缓存
  }

  /** 清缓存（不传参数 = 全清）；后台改内容后调用，不用干等 TTL 过期 */
  public clearCache(match?: (key: string) => boolean) {
    if (!match) {
      this.cache.clear();
      return;
    }
    for (const key of [...this.cache.keys()]) {
      if (match(key)) this.cache.delete(key);
    }
  }

  public async get<T>(path: string, params?: any, config?: AxiosRequestConfig): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const cacheKey = this.getCacheKey(normalizedPath, params);
    const ttl = this.guessTtlMs(normalizedPath);

    if (ttl > 0) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < ttl) {
        return cached.data;
      }
    }

    // 同一个请求正在飞：直接复用，避免并发打上游
    if (this.inFlight.has(cacheKey)) {
      return this.inFlight.get(cacheKey) as Promise<T>;
    }

    const requestPromise = (async () => {
      this.startRequest();
      // /apps/list/<n> 统一翻译成 /apps/query（POST），避开被上游风控的接口
      const translated = translateAppsListCall(normalizedPath, params);
      const requestPath = translated ? translated.path : normalizedPath;

      const send = (baseUrl: string) => {
        const url = `${baseUrl}${requestPath}`;
        return translated
          ? axios.post<T>(url, translated.body, {
              ...config,
              headers: { 'Content-Type': 'application/json', ...(config?.headers || {}) }
            })
          : axios.get<T>(url, { ...config, params });
      };

      try {
        return await this.sendWithFailover(requestPath, send);
      } finally {
        this.endRequest();
      }
    })();

    this.inFlight.set(cacheKey, requestPromise);

    try {
      const data = await requestPromise;
      if (ttl > 0) {
        this.cache.set(cacheKey, { data, timestamp: Date.now() });
      }
      return data;
    } finally {
      this.inFlight.delete(cacheKey);
    }
  }

  /** 维护结束：清掉挂起的在途请求（它们永远不会 settle），便于页面重新挂载后重新拉取 */
  public resetAfterMaintenance() {
    this.inFlight.clear();
    this.activeRequestCount = 0;
    this.isLoading.value = false;
  }

  public async post<T>(path: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;

    // axios 在 Content-Type=application/json 时会把 null 序列化成字面量 "null"，
    // 严格模式的 JSON 解析（包括本项目服务端的 express.json 默认 strict）会直接 400，
    // 所以这里统一把空 body 归一成 {}。
    const payload = data ?? {};

    const finalConfig = {
      ...config,
      headers: {
        'Content-Type': 'application/json',
        ...(config?.headers || {})
      }
    };

    this.startRequest();
    try {
      return await this.sendWithFailover(normalizedPath, (baseUrl) =>
        axios.post<T>(`${baseUrl}${normalizedPath}`, payload, finalConfig)
      );
    } finally {
      this.endRequest();
    }
  }
}

export const hmApi = new HmApiClient({
  baseUrl: '/api/v0', // 走本站代理
  // 备用直连，默认关闭（不配则候选线路只有 /api/v0）；填了会构建进 JS 包，不是秘密
  fallbackUrl: import.meta.env.VITE_API_FALLBACK
});

// 维护结束：清掉维护期间挂起的请求，配合 App.vue 的 router-view key 重新挂载拉数据
watch(isMaintenance, (on, was) => {
  if (was === true && on === false) hmApi.resetAfterMaintenance();
});

export interface SubmissionComment {
  platform: string;
  user: string;
}

export interface AppSubmissionData {
  app_id?: string;
  pkg_name?: string;
  link?: string;
}

export const submitApp = async (data: AppSubmissionData) => {
  return hmApi.post('/submit', { 
    app_id: data.app_id,
    pkg_name: data.pkg_name,
    link: data.link,
    comment: {
      platform: 'BetaHub',
      user: 'Guest'
    }
  });
};

export const submitSubstance = async (substanceId: string, comment?: SubmissionComment) => {
  return hmApi.post(`/submit_substance/${substanceId}`, {
    comment: comment || { platform: 'OpenStore', user: 'Guest' }
  });
};
