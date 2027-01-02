import axios from 'axios';
import { hmApi } from './hm-api';
import { EXCLUDE_HUAWEI_CONDITION } from './upstream-compat';

export interface NextAppCategory {
  id?: number;
  name: string;
  icon?: string;
  count?: number;
  color?: string;
  /** 该分类分组下的全部别名（来自后台 overview），点进分类时按整组查询 */
  aliases?: string[];
}

export interface NextDeviceCount {
  code: string;
  name: string;
  count: number;
  icon?: string;
}

interface CacheItem<T> {
  timestamp: number;
  data: T;
}

const CATEGORY_CACHE_TTL = 5 * 60 * 1000;
const categoriesCache = new Map<string, CacheItem<NextAppCategory[]>>();
let devicesCache: CacheItem<NextDeviceCount[]> | null = null;
const overviewInFlight = new Map<string, Promise<any>>();

// Keep the original device mapping so existing UI code can stay unchanged.
export const DEVICE_MAP: Record<string, number | undefined> = {
  all: undefined,
  phone: 0,
  tablet: 4,
  tv: 3,
  watch: 7,
  pc: 15
};

const normalizeListResponse = (response: any) => {
  let list: any[] = [];

  if (Array.isArray(response)) {
    list = response;
  } else if (Array.isArray(response?.data)) {
    list = response.data;
  } else if (Array.isArray(response?.items)) {
    list = response.items;
  } else if (Array.isArray(response?.data?.data)) {
    list = response.data.data;
  } else if (Array.isArray(response?.apps)) {
    list = response.apps;
  }

  return list.map((item: any) => item?.info || item);
};

const extractTotal = (response: any) => {
  return Number(
    response?.total ??
    response?.total_count ??
    response?.data?.total ??
    response?.data?.total_count ??
    0
  );
};

const normalizeAppDetailResponse = (response: any) => {
  const payload = response?.data ?? response;

  if (!payload) {
    return null;
  }

  const info = payload?.info || payload?.full_info || payload?.data || payload;

  if (!info || typeof info !== 'object' || Array.isArray(info)) {
    return null;
  }

  return {
    ...info,
    icon_url: info.icon_url ?? info.icon ?? null,
    average_rating:
      info.average_rating ??
      info.full_average_rating ??
      info.info_score ??
      payload?.rating?.average_rating ??
      null,
    total_star_rating_count:
      info.total_star_rating_count ??
      info.info_rate_count ??
      payload?.rating?.total_star_rating_count ??
      null,
    size: info.size ?? info.size_bytes ?? null,
    download_count_str:
      info.download_count_str ??
      info.down_count_desc ??
      (info.download_count != null ? String(info.download_count) : null)
  };
};

const getOverviewCacheKey = (device?: number) => (
  device === undefined || device === null ? 'all' : `device:${device}`
);

const fetchAppsOverview = async (device?: number) => {
  const cacheKey = getOverviewCacheKey(device);
  const cachedCategories = categoriesCache.get(cacheKey);
  const hasCachedCategories = cachedCategories && Date.now() - cachedCategories.timestamp < CATEGORY_CACHE_TTL;
  const hasCachedDevices = devicesCache && Date.now() - devicesCache.timestamp < CATEGORY_CACHE_TTL;

  if (hasCachedCategories && hasCachedDevices) {
    return {
      categories: cachedCategories?.data || [],
      devices: devicesCache?.data || []
    };
  }

  if (!overviewInFlight.has(cacheKey)) {
    overviewInFlight.set(cacheKey, axios.get('/api/public/apps/overview', {
      params: device === undefined || device === null ? undefined : { device }
    })
      .then((response) => response?.data?.data || {})
      .finally(() => {
        overviewInFlight.delete(cacheKey);
      }));
  }

  const data = await overviewInFlight.get(cacheKey);
  const categories = Array.isArray(data?.categories) ? data.categories : [];
  const devices = Array.isArray(data?.devices) ? data.devices : [];

  categoriesCache.set(cacheKey, {
    timestamp: Date.now(),
    data: categories
  });
  devicesCache = {
    timestamp: Date.now(),
    data: devices
  };

  return { categories, devices };
};

export const getCategories = async (device?: number) => {
  const cacheKey = getOverviewCacheKey(device);
  const cachedCategories = categoriesCache.get(cacheKey);

  if (cachedCategories && Date.now() - cachedCategories.timestamp < CATEGORY_CACHE_TTL) {
    return {
      data: cachedCategories.data,
      items: cachedCategories.data
    };
  }

  const overview = await fetchAppsOverview(device);
  const data = overview.categories;

  const sorted = data
    .filter((item: any) => item.count > 0)
    .sort((a: NextAppCategory, b: NextAppCategory) => (b.count || 0) - (a.count || 0));

  categoriesCache.set(cacheKey, {
    timestamp: Date.now(),
    data: sorted
  });

  return {
    data: sorted,
    items: sorted
  };
};

export const getDevices = async () => {
  if (devicesCache && Date.now() - devicesCache.timestamp < CATEGORY_CACHE_TTL) {
    return {
      data: devicesCache.data,
      items: devicesCache.data
    };
  }

  const overview = await fetchAppsOverview();
  const devices = overview.devices;

  return {
    data: devices,
    items: devices
  };
};

export const getAppsByCategory = async (
  categoryName: string,
  page = 1,
  size = 20,
  device?: number,
  aliases?: string[],
  options?: {
    sort?: string;
    desc?: boolean;
    /** 排除华为官方应用（沿用上游 exclude_huawei 的判定口径） */
    excludeHuawei?: boolean;
  }
) => {
  const apiPage = Math.max(page, 1);

  /*
   * 分类卡片上的数量是该分类「别名组」的合计（休闲益智 = 休闲益智 + 休闲 + 益智解谜），
   * 所以列表也必须按整组别名查（kind_name in (...) ），否则会像以前那样
   * 卡片写 8905，点进去只列出 12 个。
   */
  const names = aliases && aliases.length ? aliases : [categoryName];
  const categoryConditions = names.map((name) => ({ key: 'kind_name', value: name, op: 'eq' }));
  const categoryExpression =
    categoryConditions.length > 1 ? { or: categoryConditions } : categoryConditions[0];

  const conditions: any[] = [categoryExpression];
  if (device !== undefined && device !== null) {
    conditions.push({ key: 'main_device_codes', value: String(device), op: 'array_contains' });
  }
  if (options?.excludeHuawei) {
    conditions.push({ ...EXCLUDE_HUAWEI_CONDITION });
  }

  const query = new URLSearchParams({
    page: String(apiPage),
    page_size: String(size),
    detail: 'true'
  });
  if (options?.sort) query.set('sort', options.sort);
  if (options?.desc !== undefined) query.set('desc', String(options.desc));

  const response = await hmApi.post<any>(`/apps/query?${query.toString()}`, { and: conditions });

  return {
    data: normalizeListResponse(response),
    total: extractTotal(response)
  };
};

export const getAppsByDeveloper = async (
  developerName: string,
  page = 1,
  size = 20
) => {
  const name = developerName.trim();
  if (!name) return { data: [], total: 0 };

  const query = new URLSearchParams({
    page: String(Math.max(page, 1)),
    page_size: String(size),
    sort: 'download_count',
    desc: 'true',
    detail: 'true'
  });
  const response = await hmApi.post<any>(`/apps/query?${query.toString()}`, {
    and: [{ key: 'developer_name', value: name, op: 'eq' }]
  });

  return {
    data: normalizeListResponse(response),
    total: extractTotal(response)
  };
};

/** 大分类下载量增速排行的一条 */
export interface CategoryGrowthItem {
  kind_id?: number;
  kind_name: string;
  app_count?: number;
  downloads_increase?: number;
  growing_apps?: number;
  growing_app_pct?: number;
  avg_increase_per_app?: number;
  max_single_app_increase?: number;
}

/**
 * 上游「大分类下载量增速排行」。
 *
 * 附带的一层用途：分类筛选的下拉选项。
 * 比起走 /api/public/apps/overview（面板要跑 26 个分类 + 5 个设备的计数查询），
 * 这个接口上游自带 TTL 缓存，一次就够，轻得多。
 *
 * 注意它给的是**上游原始大分类** `kind_name`（93 个，含少量繁体/外语/重名的脏条目），
 * 和 /apps 分类页那套「别名组合并组」（37 组）不是一套口径。
 */
export const getCategoryGrowthRanking = async (options?: {
  days?: number;
  limit?: number;
  page?: number;
  /** 最小分类应用数，用来滤掉一两个应用的脏分类（默认交给上游的 1） */
  minApps?: number;
}) => {
  const params: Record<string, any> = {};
  if (options?.days !== undefined) params.days = options.days;
  if (options?.limit !== undefined) params.limit = options.limit;
  if (options?.page !== undefined) params.page = options.page;
  if (options?.minApps !== undefined) params.min_apps = options.minApps;

  const response = await hmApi.get<any>('/rankings/category_download_growth', params);
  return {
    data: normalizeListResponse(response) as CategoryGrowthItem[],
    total: extractTotal(response)
  };
};

/**
 * 按 kind_name 合并重名条目。
 *
 * 上游同一个分类名可能对应多个 kind_id（「体育」237 + 185、「音乐」432 + 162 …），
 * 分开显示会像重复项；合并后重算「人均增量」和「在涨占比」，
 * 保证这两个派生指标仍然自洽（上游原始值本来就等于 增量/应用数）。
 */
export const mergeCategoryGrowth = (items: CategoryGrowthItem[]): CategoryGrowthItem[] => {
  const merged = new Map<string, CategoryGrowthItem>();

  for (const raw of items || []) {
    const name = String(raw?.kind_name || '').trim();
    if (!name) continue;
    const prev = merged.get(name);
    if (!prev) {
      merged.set(name, { ...raw, kind_name: name });
      continue;
    }
    merged.set(name, {
      ...prev,
      app_count: (Number(prev.app_count) || 0) + (Number(raw.app_count) || 0),
      downloads_increase: (Number(prev.downloads_increase) || 0) + (Number(raw.downloads_increase) || 0),
      growing_apps: (Number(prev.growing_apps) || 0) + (Number(raw.growing_apps) || 0),
      max_single_app_increase: Math.max(
        Number(prev.max_single_app_increase) || 0,
        Number(raw.max_single_app_increase) || 0
      )
    });
  }

  return [...merged.values()].map((item) => {
    const count = Number(item.app_count) || 0;
    const growth = Number(item.downloads_increase) || 0;
    const growing = Number(item.growing_apps) || 0;
    return {
      ...item,
      avg_increase_per_app: count ? growth / count : 0,
      growing_app_pct: count ? (growing / count) * 100 : 0
    };
  });
};

export const searchApps = async (query: string, page = 1, size = 20) => {
  const normalizedQuery = query.trim();
  const apiPage = Math.max(page, 1);
  const params: Record<string, any> = {
    page_size: size,
    detail: true
  };

  if (!normalizedQuery) {
    params.sort = 'downloads';
    params.desc = true;
  } else {
    params.search_key = 'name';
    params.search_value = normalizedQuery;
  }

  const response = await hmApi.get<any>(`/apps/list/${apiPage}`, params);
  const list = normalizeListResponse(response);

  return {
    data: list,
    items: list,
    total: extractTotal(response)
  };
};

export const getAppDetail = async (id: string) => {
  const candidates: Array<() => Promise<any>> = [
    () => hmApi.get<any>(`/apps/app_id/${encodeURIComponent(id)}`)
  ];

  if (id.includes('.')) {
    candidates.push(() => hmApi.get<any>(`/apps/pkg_name/${encodeURIComponent(id)}`));
  }

  for (const request of candidates) {
    try {
      const response = await request();
      const detail = normalizeAppDetailResponse(response);
      if (detail) {
        return detail;
      }
    } catch (error) {
      console.warn(`[next-api] Failed to fetch app detail for ${id}`, error);
    }
  }

  return null;
};

export default hmApi;

/* ===== 新增榜单：口碑榜 / 评分榜（第三方 API） ===== */

export interface ReputationRankItem {
  app_id: string;
  name: string;
  pkg_name: string;
  developer_name: string;
  kind_name: string;
  tag_name?: string | null;
  icon_url: string;
  rating: number;
  weighted_score: number;
  sample_count: number;
  positive_sample_count: number;
  confidence_weight?: number;
  actual_days?: number;
  baseline_date?: string;
  snapshot_date?: string;
  has_correction?: boolean;
}

export interface ReputationCategory {
  kind_name: string;
  tag_name?: string | null;
}

export interface RatingRankItem {
  app_id: string;
  name: string;
  pkg_name: string;
  developer_name: string;
  icon_url: string;
  average_rating: string;
  download_count: number;
  total_star_rating_count: number;
}

export interface ReputationRankingData {
  items: ReputationRankItem[];
  categories: ReputationCategory[];
}

export interface RatingRankingData {
  items: RatingRankItem[];
  total: number;
}

/** 口碑榜：按加权口碑评分排序，data.items 是应用列表 */
export const getReputationRankingData = async (params: {
  limit?: number;
  days?: number;
  minSamples?: number;
  sort?: 'weighted' | 'raw';
  kindName?: string;
  tagName?: string;
} = {}): Promise<ReputationRankingData> => {
  const query: Record<string, any> = {};
  if (params.limit !== undefined) query.limit = params.limit;
  if (params.days !== undefined) query.days = params.days;
  if (params.minSamples !== undefined) query.min_samples = params.minSamples;
  if (params.sort !== undefined) query.sort = params.sort;
  if (params.kindName) query.kind_name = params.kindName;
  if (params.tagName) query.tag_name = params.tagName;
  const res = await hmApi.get<any>('/rankings/reputation', query);
  const payload = res?.data || {};
  return {
    items: Array.isArray(payload.items) ? payload.items : [],
    categories: Array.isArray(payload.categories) ? payload.categories : [],
  };
};

/** 兼容只需要条目列表的旧调用 */
export const getReputationRanking = async (params: { limit?: number } = {}) =>
  (await getReputationRankingData({ limit: params.limit ?? 50 })).items;

/** 评分榜：按评分排序，data 是应用列表 */
export const getRatingRankingData = async (params: {
  limit?: number;
  page?: number;
  excludePattern?: string;
  timeRange?: string;
} = {}): Promise<RatingRankingData> => {
  const query: Record<string, any> = {};
  if (params.limit !== undefined) query.limit = params.limit;
  if (params.page !== undefined) query.page = params.page;
  if (params.excludePattern) query.exclude_pattern = params.excludePattern;
  if (params.timeRange) query.time_range = params.timeRange;
  const res = await hmApi.get<any>('/rankings/ratings', query);
  return {
    items: Array.isArray(res?.data) ? res.data : [],
    total: Number(res?.total ?? res?.data?.length ?? 0) || 0,
  };
};

/** 兼容只需要条目列表的旧调用 */
export const getRatingRanking = async (params: { limit?: number } = {}) =>
  (await getRatingRankingData({ limit: params.limit ?? 50 })).items;

/* ===== 新星榜：早期应用下载增速 / 细分赛道下载增速 ===== */

export interface TrackGrowthItem {
  rank_type: 'category' | 'segment' | string;
  kind_id?: number;
  kind_name: string;
  segment_name?: string | null;
  app_count: number;
  downloads_increase: number;
  avg_increase_per_app: number;
  growing_apps: number;
  growing_app_pct: number;
  no_baseline_apps: number;
  max_single_app_increase: number;
  max_single_app_share_pct?: number | null;
}

const normalizeGrowthRankingResponse = (response: any) => {
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.items)
      ? response.items
      : Array.isArray(response)
        ? response
        : [];
  return {
    items: list as TrackGrowthItem[],
    total: Number(response?.total ?? response?.data?.total ?? list.length) || 0,
  };
};

export const getNewAppDownloadGrowth = async (options: {
  days?: number;
  limit?: number;
  page?: number;
  minApps?: number;
  minDownloads?: number;
  maxDownloads?: number;
  level?: 'segment' | 'category';
} = {}) => {
  const params: Record<string, any> = {};
  if (options.days !== undefined) params.days = options.days;
  if (options.limit !== undefined) params.limit = options.limit;
  if (options.page !== undefined) params.page = options.page;
  if (options.minApps !== undefined) params.min_apps = options.minApps;
  if (options.minDownloads !== undefined) params.min_downloads = options.minDownloads;
  if (options.maxDownloads !== undefined) params.max_downloads = options.maxDownloads;
  if (options.level !== undefined) params.level = options.level;

  const response = await hmApi.get<any>('/rankings/new_app_download_growth', params);
  return normalizeGrowthRankingResponse(response);
};

export const getSegmentDownloadGrowth = async (options: {
  days?: number;
  limit?: number;
  page?: number;
  minApps?: number;
} = {}) => {
  const params: Record<string, any> = {};
  if (options.days !== undefined) params.days = options.days;
  if (options.limit !== undefined) params.limit = options.limit;
  if (options.page !== undefined) params.page = options.page;
  if (options.minApps !== undefined) params.min_apps = options.minApps;

  const response = await hmApi.get<any>('/rankings/segment_download_growth', params);
  return normalizeGrowthRankingResponse(response);
};

/* ===== 每日下载王时间线 ===== */

export interface DailyDownloadKing {
  app_id: string;
  app_name: string;
  icon_url: string;
  pkg_name: string;
  daily_increment: number;
  current_download_count: number;
  report_date: string;
}

export const getDailyDownloadKings = async (): Promise<DailyDownloadKing[]> => {
  const [datesResponse, appsResponse] = await Promise.all([
    hmApi.get<any>('/rankings/max_download'),
    hmApi.get<any>('/apps/list/1', {
      page_size: 20,
      sort: 'download_count',
      desc: true,
      exclude_huawei: true,
      detail: true,
    }),
  ]);

  const rawDates = datesResponse?.data?.data ?? datesResponse?.data ?? datesResponse;
  const reportDates = [
    ...new Set(
      (Array.isArray(rawDates) ? rawDates : [])
        .map((item: any) => String(item?.report_date || item?.date || '').slice(0, 10))
        .filter(Boolean)
    ),
  ].sort() as string[];

  if (!reportDates.length) return [];

  const appsRaw = appsResponse?.data?.data ?? appsResponse?.data ?? appsResponse;
  const candidates = (Array.isArray(appsRaw) ? appsRaw : [])
    .filter((app: any) => app?.pkg_name)
    .slice(0, 20);

  const metricLists = await Promise.all(
    candidates.map(async (app: any) => {
      try {
        const res = await hmApi.get<any>(`/apps/metrics/${encodeURIComponent(app.pkg_name)}`);
        const payload = res?.data?.data ?? res?.data ?? res;
        return { app, list: Array.isArray(payload) ? payload : [] };
      } catch {
        return { app, list: [] as any[] };
      }
    })
  );

  const dailyCandidates = new Map<string, DailyDownloadKing[]>();
  for (const { app, list } of metricLists) {
    const byDay = new Map<string, number>();
    for (const item of list) {
      const date = String(item?.created_at || '').slice(0, 10);
      const count = Number(item?.download_count);
      if (!date || !Number.isFinite(count)) continue;
      byDay.set(date, Math.max(byDay.get(date) ?? 0, count));
    }
    const snapshots = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    for (let i = 1; i < snapshots.length; i += 1) {
      const [date, current] = snapshots[i];
      const increment = current - snapshots[i - 1][1];
      if (increment <= 0) continue;
      const entry: DailyDownloadKing = {
        app_id: String(app.app_id || ''),
        app_name: String(app.name || app.pkg_name),
        icon_url: String(app.icon_url || ''),
        pkg_name: String(app.pkg_name || ''),
        daily_increment: increment,
        current_download_count: current,
        report_date: date,
      };
      const bucket = dailyCandidates.get(date);
      if (bucket) bucket.push(entry);
      else dailyCandidates.set(date, [entry]);
    }
  }

  return reportDates
    .map((date) => {
      const list = dailyCandidates.get(date);
      if (!list?.length) return null;
      return [...list].sort(
        (a, b) => b.daily_increment - a.daily_increment || b.current_download_count - a.current_download_count
      )[0];
    })
    .filter((item): item is DailyDownloadKing => !!item && !!item.app_id);
};

/* ===== 手表应用专区 ===== */

export type WatchAppSort = 'download_count' | 'release_date' | 'average_rating' | 'listed_at';

export interface WatchAppPermission {
  description: string;
  group_desc: string;
  label: string;
  permission_str: string;
}

export interface WatchAppItem {
  app_id: string;
  id?: string;
  name: string;
  pkg_name: string;
  icon_url: string;
  developer_name: string;
  kind_name: string;
  brief_desc?: string;
  version?: string;
  download_count?: number | string | null;
  download_count_str?: string | null;
  down_count_desc?: string | null;
  average_rating?: string | number | null;
  total_star_rating_count?: number | string | null;
  main_device_codes?: string[];
  release_date?: string | number | null;
  updated_at?: string | number | null;
  listed_at?: string | number | null;
  watch_only?: boolean;
}

export interface WatchAppDetail extends WatchAppItem {
  description?: string;
  new_features?: string;
  upgrade_msg?: string;
  permissions: WatchAppPermission[];
  screen_shots?: unknown[];
  new_screen_shots?: unknown[];
  watch_screen_shots: string[];
  size?: string | number | null;
  size_bytes?: string | number | null;
  privacy_url?: string;
  [key: string]: any;
}

const normalizeDeviceCodes = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw.split(',').map((item) => item.trim()).filter(Boolean);
  }
  return [];
};

export const isWatchOnlyApp = (app: Record<string, any> | null | undefined): boolean => {
  const codes = normalizeDeviceCodes(app?.main_device_codes);
  return codes.length === 1 && codes[0] === '7';
};

const normalizeWatchAppItem = (raw: any): WatchAppItem => {
  const app = raw?.info || raw || {};
  const codes = normalizeDeviceCodes(app.main_device_codes);
  return {
    ...app,
    app_id: String(app.app_id || app.id || ''),
    name: String(app.name || ''),
    pkg_name: String(app.pkg_name || ''),
    icon_url: String(app.icon_url || app.icon || ''),
    developer_name: String(app.developer_name || ''),
    kind_name: String(app.kind_name || ''),
    main_device_codes: codes,
    watch_only: codes.length === 1 && codes[0] === '7',
  };
};

export const getWatchApps = async (options: {
  page?: number;
  pageSize?: number;
  sort?: WatchAppSort;
  desc?: boolean;
  keyword?: string;
} = {}) => {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(options.pageSize) || 12));
  const sort = options.sort || 'download_count';
  const desc = options.desc !== false;
  const keyword = String(options.keyword || '').trim();

  const conditions: Array<Record<string, unknown>> = [
    { key: 'main_device_codes', value: '7', op: 'array_contains' },
  ];
  if (keyword) {
    conditions.push({
      or: [
        { key: 'name', value: `%${keyword}%`, op: 'ilike' },
        { key: 'developer_name', value: `%${keyword}%`, op: 'ilike' },
        { key: 'pkg_name', value: `%${keyword}%`, op: 'ilike' },
      ],
    });
  }

  const query = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    sort,
    desc: String(desc),
    detail: 'true',
  });
  const response = await hmApi.post<any>(`/apps/query?${query.toString()}`, { and: conditions });
  const list = normalizeListResponse(response)
    .map(normalizeWatchAppItem)
    .filter((app) => app.app_id);

  return {
    data: list,
    total: extractTotal(response),
  };
};

const WATCH_SCREENSHOT_PATH_RE = /^\/application\/screenshut[A-Za-z0-9]*\//i;

// 手表截图需要 /watch/ 设备路径。
const toWatchScreenshotUrl = (raw: unknown): string => {
  const value =
    typeof raw === 'string'
      ? raw
      : raw && typeof raw === 'object' && typeof (raw as any).url === 'string'
        ? (raw as any).url
        : '';
  if (!value) return '';

  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.dbankcdn.com')) return '';
    if (!WATCH_SCREENSHOT_PATH_RE.test(parsed.pathname)) return '';
    parsed.pathname = parsed.pathname.replace(
      /^(\/application\/screenshut[A-Za-z0-9]*\/)(?:[A-Za-z0-9_-]+\/)?/i,
      '$1watch/'
    );
    return parsed.toString();
  } catch {
    return '';
  }
};

export const collectWatchScreenshots = (info: Record<string, any> | null | undefined): string[] => {
  const pools = [info?.watch_screen_shots, info?.screen_shots, info?.new_screen_shots];
  const seen = new Set<string>();
  const list: string[] = [];

  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    for (const item of pool) {
      const url = toWatchScreenshotUrl(item);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      list.push(url);
    }
  }
  return list;
};

const normalizeWatchPermissions = (raw: unknown): WatchAppPermission[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item: any) => {
      if (!item || typeof item !== 'object') return null;
      const label = String(item.label || item.name || '').trim();
      const permissionStr = String(item.permission_str || item.permission || '').trim();
      if (!label && !permissionStr) return null;
      return {
        label: label || permissionStr,
        description: String(item.description || '').trim(),
        group_desc: String(item.group_desc || '应用权限').trim() || '应用权限',
        permission_str: permissionStr,
      };
    })
    .filter((item): item is WatchAppPermission => !!item);
};

const extractWearableDetail = (response: any): Record<string, any> | null => {
  if (!response?.success || !response?.data || typeof response.data !== 'object') return null;
  const payload = response.data;
  const data = payload.info || payload.full_info || payload.app_info || payload.data || payload;
  return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
};

// 合并应用详情与 appinfo，wearable 可用时优先。
export const getWatchAppDetail = async (id: string): Promise<WatchAppDetail | null> => {
  const rawId = String(id || '').trim();
  if (!rawId) return null;

  const [wearableResponse, appResponse, infoResponse] = await Promise.all([
    hmApi.get<any>('/miaomiao/wearable', { input: rawId }).catch(() => null),
    hmApi
      .get<any>(`/apps/app_id/${encodeURIComponent(rawId)}`)
      .catch(() => null),
    hmApi.get<any>('/miaomiao/appinfo', { input: rawId }).catch(() => null),
  ]);

  const wearable = extractWearableDetail(wearableResponse);
  const core = appResponse?.success === false ? null : normalizeAppDetailResponse(appResponse);
  const info =
    infoResponse?.success && infoResponse?.data && typeof infoResponse.data === 'object'
      ? infoResponse.data
      : null;

  if (!wearable && !core && !info) return null;

  const merged: Record<string, any> = {
    ...(core || {}),
    ...(info || {}),
    ...(wearable || {}),
  };
  const deviceCodes = normalizeDeviceCodes(
    merged.main_device_codes ?? core?.main_device_codes ?? info?.main_device_codes
  );
  const screenshots = collectWatchScreenshots({
    watch_screen_shots: wearable?.watch_screen_shots ?? wearable?.watch_screenshots,
    screen_shots: [
      ...(Array.isArray(wearable?.screen_shots) ? wearable.screen_shots : []),
      ...(Array.isArray(core?.screen_shots) ? core.screen_shots : []),
    ],
    new_screen_shots: [
      ...(Array.isArray(wearable?.new_screen_shots) ? wearable.new_screen_shots : []),
      ...(Array.isArray(core?.new_screen_shots) ? core.new_screen_shots : []),
    ],
  });

  const rawDownload =
    wearable?.download_count ??
    wearable?.down_count ??
    core?.download_count ??
    info?.down_count ??
    null;
  const numericDownload =
    rawDownload !== null && rawDownload !== '' && Number.isFinite(Number(rawDownload))
      ? Number(rawDownload)
      : rawDownload;
  const rawSize =
    wearable?.size_bytes ??
    core?.size ??
    core?.size_bytes ??
    info?.size_bytes ??
    null;
  const updateNotes =
    wearable?.new_features ||
    wearable?.upgrade_msg ||
    core?.new_features ||
    core?.upgrade_msg ||
    info?.new_features ||
    info?.upgrade_msg ||
    '';

  const detail: WatchAppDetail = {
    ...merged,
    app_id: String(wearable?.app_id || core?.app_id || info?.app_id || rawId),
    name: String(wearable?.name || core?.name || info?.name || ''),
    pkg_name: String(wearable?.pkg_name || core?.pkg_name || info?.pkg_name || ''),
    icon_url: String(
      wearable?.icon_url || core?.icon_url || info?.icon_url || merged.icon_url || ''
    ),
    developer_name: String(
      wearable?.developer_name ||
        core?.developer_name ||
        info?.developer_name ||
        merged.developer_name ||
        ''
    ),
    kind_name: String(
      wearable?.kind_name || core?.kind_name || info?.kind_name || merged.kind_name || ''
    ),
    brief_desc: String(
      wearable?.brief_desc || core?.brief_desc || info?.brief_desc || merged.brief_desc || ''
    ),
    version: String(
      wearable?.version || core?.version || info?.version || merged.version || ''
    ),
    download_count: numericDownload,
    download_count_str:
      wearable?.download_count_str ||
      core?.download_count_str ||
      info?.down_count_desc ||
      merged.download_count_str ||
      null,
    average_rating:
      wearable?.average_rating ??
      core?.average_rating ??
      core?.full_average_rating ??
      info?.average_rating ??
      merged.average_rating ??
      null,
    main_device_codes: deviceCodes.length ? deviceCodes : ['7'],
    watch_only: isWatchOnlyApp({
      main_device_codes: deviceCodes.length ? deviceCodes : ['7'],
    }),
    permissions: normalizeWatchPermissions(
      wearable?.permissions ?? info?.permissions ?? core?.permissions
    ),
    watch_screen_shots: screenshots,
    new_features: updateNotes,
    size: rawSize,
    privacy_url: String(
      wearable?.privacy_url || core?.privacy_url || info?.privacy_url || merged.privacy_url || ''
    ),
  };

  return detail;
};
