import { ref } from 'vue';
import { onWS } from './ws';
import { hmApi } from './hm-api';

/*
 * 「保存即失效」：后台保存后服务端广播 `<x>:update`，这里记录事件类型与
 * 载荷并递增 contentVersion，由各页面按需刷新。WS 需要登录态，匿名访客靠
 * 各自的 TTL 兜底。
 */
export const contentVersion = ref(0);
export const contentEventType = ref('');
export const contentEventPayload = ref<unknown>(null);

/** 会触发前台刷新的后台事件（日志类不在此列） */
const CONTENT_EVENTS = new Set([
  'site_cards:update',
  'about:update',
  'apps:update',
  'announcements:update',
  'links:update',
  'groups:update',
  'changelogs:update',
  'incidents:update',
  'submissions:update',
]);

let bound = false;

/** 注册一次即可（在 main.ts 里调用） */
export const initContentRefresh = () => {
  if (bound) return;
  bound = true;
  onWS((type: string, payload: unknown) => {
    if (!CONTENT_EVENTS.has(type)) return;
    // 页面卡片只是配置变更，不影响上游应用列表与榜单数据
    if (type !== 'site_cards:update') hmApi.clearCache();
    contentEventType.value = type;
    contentEventPayload.value = payload ?? null;
    contentVersion.value += 1;
  });
};
