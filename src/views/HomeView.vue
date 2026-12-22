<template>
  <!--
    首页/推荐只通过顶部的页签按钮切换：
    之前这里绑了左右滑动切页签，浏览列表时经常误触发，已经移除。
  -->
  <main class="home-view">
    <Teleport to="#header-teleport-target">
      <Transition name="fade-slide">
        <div v-if="isActiveHome && layoutStore.showCustomTitle" class="device-tabs header-device-tabs">
          <div 
            class="tab-glider" 
            :style="{ 
              width: 'calc(50% - 3px)',
              transform: `translateX(${homeTab === 'system' ? '100%' : '0'})`
            }"
          ></div>
          <div 
            class="device-tab" 
            :class="{ active: homeTab === 'home' }" 
            @click="homeTab = 'home'"
            :style="{ width: '50%' }"
          >
            <span class="tab-label">首页</span>
          </div>
          <div 
            class="device-tab" 
            :class="{ active: homeTab === 'system' }" 
            @click="homeTab = 'system'"
            :style="{ width: '50%' }"
          >
            <span class="tab-label">推荐</span>
          </div>
        </div>
      </Transition>
    </Teleport>

    <section class="dashboard-container">
      <div class="home-toolbar" ref="toolbarRef">
        <div class="greeting-text">{{ greeting }}</div>
        <div class="device-tabs">
          <div 
            class="tab-glider" 
            :style="{ 
              width: 'calc(50% - 6px)',
              transform: `translateX(${homeTab === 'system' ? '100%' : '0'})`
            }"
          ></div>
          <div 
            class="device-tab" 
            :class="{ active: homeTab === 'home' }" 
            @click="homeTab = 'home'"
            :style="{ width: '50%' }"
          >
            <span class="tab-label">首页</span>
          </div>
          <div 
            class="device-tab" 
            :class="{ active: homeTab === 'system' }" 
            @click="homeTab = 'system'"
            :style="{ width: '50%' }"
          >
            <span class="tab-label">推荐</span>
          </div>
        </div>
      </div>
      <ActiveIncidents />

      <!-- 用 v-show：只切换显隐，组件不重建，切回来复用数据、不重复请求 -->
      <el-row v-show="homeTab === 'system' && siteCards.length > 0" :gutter="20" class="site-cards-row">
        <el-col
          v-for="card in siteCards"
          :key="card.id"
          :span="getCardStyle(card).span"
          :xs="24"
          class="site-card-col"
        >
          <el-card class="site-card" :class="{ 'music-card-wrapper': card.key === 'music' }" shadow="hover">
            <template #header>
              <div class="site-card-header">
                <div class="header-left">
                  <div class="accent-bar" :class="card.key === 'music' ? 'bg-red' : getCardStyle(card).accent"></div>
                  <span class="card-title">{{ card.title }}</span>
                </div>
               </div>
            </template>

            <template v-if="card.key === 'music'">
              <div class="music-card-content" @click.stop="goMusic()">
                <div class="music-card-copy">
                  <p class="music-card-desc">每日推荐、歌单与排行榜，边听边逛应用市场</p>
                  <div class="music-actions">
                    <button
                      v-for="entry in MUSIC_ENTRIES"
                      :key="entry.label"
                      type="button"
                      class="music-action-btn"
                      @click.stop="goMusic(entry.view)"
                    >
                      {{ entry.label }}
                    </button>
                  </div>
                </div>
                <img src="/music.png" class="music-card-img" alt="" aria-hidden="true" />
              </div>
            </template>

            <template v-else-if="card.key === 'friend_links'">
              <div v-if="friendLinks.length > 0" class="friend-links-grid">
                <a
                  v-for="item in friendLinks"
                  :key="item.id"
                  class="friend-link-item"
                  :href="item.url"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img :src="friendLinkIcon(item)" class="friend-link-icon" alt="" />
                  <span class="friend-link-name">{{ item.name }}</span>
                </a>
              </div>
              <div v-else class="empty-text">暂无链接</div>
            </template>

            <template v-else-if="card.key === 'group_chats'">
              <div v-if="groupChats.length > 0" class="group-chats-grid">
                <template v-for="item in groupChats" :key="item.id">
                  <a
                    v-if="item.link"
                    class="group-chat-item"
                    :href="item.link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <el-avatar :size="32" :src="item.avatar_url || undefined">
                      {{ item.name?.slice(0, 1) }}
                    </el-avatar>
                    <span class="group-chat-name">{{ item.name }}</span>
                  </a>
                  <div v-else class="group-chat-item is-disabled">
                    <el-avatar :size="32" :src="item.avatar_url || undefined">
                      {{ item.name?.slice(0, 1) }}
                    </el-avatar>
                    <span class="group-chat-name">{{ item.name }}</span>
                  </div>
                </template>
              </div>
              <div v-else class="empty-text">暂无群聊</div>
            </template>

            <template v-else-if="card.key === 'announcements'">
              <div v-if="announcements.length > 0" class="announcements-list">
                <div v-for="item in announcements" :key="item.id" class="announcement-item">
                  <div class="announcement-title">{{ item.title }}</div>
                  <div class="announcement-content markdown-body" v-html="item.content_html" />
                </div>
              </div>
              <div v-else class="empty-text">暂无公告</div>
            </template>

            <template v-else-if="card.key === 'apps'">
              <div v-if="publicApps.length > 0" class="apps-list" @click="router.push({ name: 'app-cards' })">
                <template v-for="item in publicApps" :key="item.id">
                  <img
                    v-if="getAppIconUrl(item) && !failedIcons.has(item.id)"
                    :src="getAppIconUrl(item)"
                    class="app-icon"
                    :title="item.name"
                    alt=""
                    @error="onIconError(item)"
                  />
                  <div v-else class="app-icon fallback-icon" :title="item.name">
                    <svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
                      <path fill="currentColor" d="M511.6 76.3C264.3 76.2 64 276.4 64 523.5 64 718.9 189.3 885 363.8 946c23.5 5.9 19.9-10.8 19.9-22.2v-77.5c-135.7 15.9-141.2-73.9-150.8-88.9C215 726 171.5 718 184.5 703c30.9-15.9 62.4 4 98.9 57.9 26.4 39.1 77.9 32.5 104 26 5.7-23.5 17.9-44.5 34.7-60.8-140.6-25.2-199.2-111-199.2-213 0-49.5 16.3-95 48.3-131.7-20.4-60.5 1.9-112.3 4.9-120 58.1-5.2 118.5 41.6 123.2 45.3 33-8.9 70.7-13.6 112.9-13.6 42.4 0 80.2 4.9 113.5 13.9 11.3-8.6 67.3-48.8 121.3-43.9 2.9 7.7 24.7 58.3 5.5 118 32.4 36.8 48.9 82.7 48.9 132.3 0 102.2-59 188.1-200 212.9a127.5 127.5 0 0 1 38.1 91v112.5c.8 9 0 17.9 15 17.9 177.1-59.7 304.6-227 304.6-424.1 0-247.2-200.4-447.3-447.5-447.3z"></path>
                    </svg>
                  </div>
                </template>
              </div>
              <div v-else class="empty-text">暂无应用</div>
            </template>

            <template v-else>
              <el-empty description="暂不支持的卡片" />
            </template>
          </el-card>
        </el-col>
      </el-row>

      <!-- 板块顺序 / 显示与否由后台「首页配置 → 首页」的卡片列表决定 -->
      <component
        v-for="card in visibleHomeCards"
        :is="HOME_SECTIONS[card.key]"
        :key="card.key"
        :id="`home-section-${card.key}`"
        v-show="homeTab === 'home'"
        class="home-section"
        :rank-variant="card.rankVariant"
        :rank-order="card.rankOrder"
        :active="card.key === 'topic-spotlight' ? homeTab === 'home' : undefined"
        v-bind="sectionExtraProps(card)"
      />
    </section>

    <!-- 右侧快速导航：跳到本页各个卡片 -->
    <nav v-if="homeTab === 'home' && anchorItems.length > 1" class="home-anchor-nav">
      <button
        v-for="item in anchorItems"
        :key="item.key"
        type="button"
        class="anchor-item"
        :class="{ 'is-active': activeAnchor === item.key }"
        @click="scrollToSection(item.key)"
      >
        <span class="anchor-label">{{ item.label }}</span>
        <span class="anchor-dot"></span>
      </button>
    </nav>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, onActivated, onDeactivated, watch } from 'vue';
import type { Component } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useLayoutStore } from '../stores/layout';

defineOptions({
  name: 'HomeView'
});

import ActiveIncidents from '../components/ActiveIncidents.vue';
import SystemStatusCard from '../components/SystemStatusCard.vue';
import OverviewCard from '../components/OverviewCard.vue';
import TopicSpotlight from '../components/TopicSpotlight.vue';
import RankOverview from '../components/RankOverview.vue';
import ChartDistributionRow from '../components/ChartDistributionRow.vue';
import AppListSection from '../components/AppListSection.vue';
import QuickEntriesCard from '../components/QuickEntriesCard.vue';
import {
  getPublicAnnouncements,
  getPublicApps,
  getPublicFriendLinks,
  getPublicGroupChats,
  getPublicSiteCards,
  type Announcement,
  type AppItem,
  type FriendLink,
  type GroupChat,
  type SiteCard,
} from '../services/admin';
import { getAppIconUrl } from '../utils/app-info';
import { normalizeQuickEntries, type QuickEntry } from '../utils/quick-entries';
import {
  contentEventPayload,
  contentEventType,
  contentVersion,
} from '../services/content-refresh';
import { usePageActive } from '../utils/page-active';

const router = useRouter();
const layoutStore = useLayoutStore();
// 首页被 keep-alive 缓存：切走后 WS 广播不该把取数拉起来（见下面的 contentVersion watch）
const pageActive = usePageActive();
const toolbarRef = ref<HTMLElement | null>(null);

const greeting = ref('');

const updateGreeting = () => {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) {
    greeting.value = '尊敬的用户早上好~';
  } else if (hour >= 12 && hour < 14) {
    greeting.value = '尊敬的用户中午好~';
  } else if (hour >= 14 && hour < 18) {
    greeting.value = '尊敬的用户下午好~';
  } else {
    greeting.value = '尊敬的用户晚上好~';
  }
};

const siteCards = ref<SiteCard[]>([]);

/*
 * 首页「探索」页签的板块：顺序和显隐都来自后台「首页配置 → 首页」，
 * key 对应后台里的卡片标识，取不到配置时用下面的默认顺序兜底。
 */
const HOME_SECTIONS: Record<string, Component> = {
  'system-status': SystemStatusCard,
  overview: OverviewCard,
  quick_entries: QuickEntriesCard,
  'topic-spotlight': TopicSpotlight,
  'rank-overview': RankOverview,
  'chart-distribution': ChartDistributionRow,
  'app-list': AppListSection,
};
const HOME_CARD_FALLBACK = ['system-status', 'overview', 'quick_entries', 'topic-spotlight', 'rank-overview', 'chart-distribution', 'app-list'];
type HomeCardConfig = {
  key: string;
  title?: string;
  entries?: QuickEntry[];
  rankVariant: 'classic' | 'stacked' | 'both';
  rankOrder: 'stacked' | 'classic';
};

const fallbackHomeCards = (): HomeCardConfig[] =>
  HOME_CARD_FALLBACK.map((key) => ({
    key,
    title: key === 'quick_entries' ? '快捷入口' : undefined,
    entries: key === 'quick_entries' ? normalizeQuickEntries(null) : undefined,
    rankVariant: 'classic' as const,
    rankOrder: 'stacked' as const,
  }));

/*
 * 上次拿到的板块配置，只作兜底（配置接口失败时）。
 * 不能拿它先挂板块：缓存里可能还留着后台已关掉的卡片，挂上去会连数据请求一起发出去。
 */
const HOME_CARDS_CACHE_KEY = 'openstore:home-cards';

const readCachedHomeCards = (): HomeCardConfig[] => {
  try {
    const raw = localStorage.getItem(HOME_CARDS_CACHE_KEY);
    if (!raw) return fallbackHomeCards();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallbackHomeCards();
    // 过滤掉已经不认得的 key（版本升级删掉板块后残留的）
    const valid = parsed.filter((item) => item && typeof item.key === 'string' && HOME_SECTIONS[item.key]);
    if (!valid.length) return fallbackHomeCards();
    return valid.map((item: any) => ({
      ...item,
      entries:
        item.key === 'quick_entries'
          ? normalizeQuickEntries(item.entries)
          : undefined,
    }));
  } catch {
    return fallbackHomeCards();
  }
};

const cacheHomeCards = (value: HomeCardConfig[]) => {
  try {
    localStorage.setItem(HOME_CARDS_CACHE_KEY, JSON.stringify(value));
  } catch {
    /* 隐私模式 / 配额满：存不下就算了，只是会退回原来的闪烁 */
  }
};

/** 配置就绪前不放板块：先挂载等于先请求 */
const homeCardsReady = ref(false);
/** 首屏渲染用的板块列表：配置没就绪就是空的 */
const visibleHomeCards = computed(() => (homeCardsReady.value ? homeCards.value : []));

const sectionExtraProps = (card: HomeCardConfig) => {
  if (card.key !== 'quick_entries') return {};
  return {
    title: card.title || '快捷入口',
    entries: card.entries || normalizeQuickEntries(null),
  };
};

/** 右侧快速导航：跟着首页卡片的顺序生成 */
const ANCHOR_LABELS: Record<string, string> = {
  'system-status': '系统状态',
  overview: '市场概览',
  quick_entries: '快捷入口',
  'topic-spotlight': '专题推荐',
  'rank-overview': '榜单图表',
  'chart-distribution': '数据分布',
  'app-list': '应用搜索'
};

const anchorItems = computed(() =>
  visibleHomeCards.value
    .filter((card) => ANCHOR_LABELS[card.key])
    .map((card) => ({ key: card.key, label: ANCHOR_LABELS[card.key] }))
);

const activeAnchor = ref('');

/** 顶栏是 fixed 的，滚动时要把它和一点留白扣掉，否则卡片会被盖住 */
const scrollOffset = () => {
  const header = document.querySelector('.header') as HTMLElement | null;
  return (header?.offsetHeight || 56) + 12;
};

const scrollToSection = (key: string) => {
  const el = document.getElementById(`home-section-${key}`);
  if (!el) return;
  window.scrollTo({
    top: el.getBoundingClientRect().top + window.scrollY - scrollOffset(),
    behavior: 'smooth'
  });
};

let anchorRaf = 0;
/**
 * 中线法（主流 scroll-spy 做法）：
 * 在可视区域（扣掉固定顶栏）的正中画一条水平线，取「顶部已经越过这条线」的最后一个板块作为当前项。
 * 比「谁先越过顶栏阈值」稳定：板块高度差别很大时也不会在长板块里被下一个板块抢走。
 */
const updateActiveAnchor = () => {
  anchorRaf = 0;
  if (!anchorItems.value.length) return;
  const viewTop = scrollOffset();
  const viewBottom = window.innerHeight;
  if (viewBottom <= viewTop) return;

  const line = viewTop + (viewBottom - viewTop) / 2;

  let current = '';
  for (const item of anchorItems.value) {
    const el = document.getElementById(`home-section-${item.key}`);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= line) current = item.key;
  }

  // 滚到页面底部时最后一个板块可能还没越过中线，直接兜到它
  const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
  if (atBottom) current = anchorItems.value[anchorItems.value.length - 1].key;

  if (current) activeAnchor.value = current;
  else if (!activeAnchor.value) activeAnchor.value = anchorItems.value[0].key;
};

const onAnchorScroll = () => {
  if (!anchorRaf) anchorRaf = requestAnimationFrame(updateActiveAnchor);
};

onMounted(() => {
  window.addEventListener('scroll', onAnchorScroll, { passive: true });
  updateActiveAnchor();
});

onUnmounted(() => {
  window.removeEventListener('scroll', onAnchorScroll);
  if (anchorRaf) cancelAnimationFrame(anchorRaf);
});
/** 首屏空着不好看，配置真的拿不到时才用缓存 */
const homeCards = ref<HomeCardConfig[]>([]);

// 卡片配置重新拉取的底线：页面被 keep-alive 缓存，一分钟内切回来不重复请求；
// 后台改配置会通过 WS 广播立刻刷新（见下面的 watch）
const SITE_CONFIG_REFRESH_MS = 60_000;
let homeCardsFetchedAt = 0;
let homeCardsLoaded = false;
let homeCardsRequest: Promise<void> | null = null;

const loadHomeCards = (force = false): Promise<void> => {
  if (!force && homeCardsLoaded && Date.now() - homeCardsFetchedAt < SITE_CONFIG_REFRESH_MS) {
    return Promise.resolve();
  }
  if (homeCardsRequest) return homeCardsRequest;
  homeCardsRequest = (async () => {
    try {
      const cards = await getPublicSiteCards('home');
      // 接口成功但一张都没启用，说明后台确实全关了，这里保持空列表
      homeCards.value = toHomeCardConfigs(cards);
      cacheHomeCards(homeCards.value);
    } catch {
      // 拉不到配置才退回缓存，否则可能渲染出已关闭的卡片
      homeCards.value = readCachedHomeCards();
    } finally {
      homeCardsLoaded = true;
      homeCardsFetchedAt = Date.now();
      homeCardsReady.value = true;
      homeCardsRequest = null;
    }
  })();
  return homeCardsRequest;
};
const friendLinks = ref<FriendLink[]>([]);
const groupChats = ref<GroupChat[]>([]);
const announcements = ref<Announcement[]>([]);
const publicApps = ref<AppItem[]>([]);
const homeTab = ref<'home' | 'system'>('home');
const isActiveHome = ref(true);

const failedIcons = ref(new Set<number | string>());

const onIconError = (item: AppItem) => {
  failedIcons.value.add(item.id);
};

const getCardStyle = (card: SiteCard) => {
  let parsed: any = {};
  try {
    parsed = JSON.parse(card.style || '{}');
  } catch {
    parsed = {};
  }
  const span = parsed.span === 12 ? 12 : 24;
  const accent = typeof parsed.accent === 'string' && parsed.accent.trim() ? parsed.accent.trim() : 'bg-yellow';
  return { span, accent };
};

/** 榜单排行卡片在前台用哪种样式：后台「首页配置」里选的 */
const rankVariantOf = (card: SiteCard): 'classic' | 'stacked' | 'both' => {
  try {
    const parsed = JSON.parse(card.style || '{}');
    if (parsed.rankVariant === 'stacked' || parsed.rankVariant === 'both') return parsed.rankVariant;
  } catch {
    /* 配置坏了就当默认值 */
  }
  return 'classic';
};

/** 「两个都显示」时谁在上面：默认堆叠用量图在上（沿用原来的顺序） */
const rankOrderOf = (card: SiteCard): 'stacked' | 'classic' => {
  try {
    const parsed = JSON.parse(card.style || '{}');
    if (parsed.rankOrder === 'classic') return 'classic';
  } catch {
    /* 配置坏了就当默认值 */
  }
  return 'stacked';
};

const toHomeCardConfigs = (cards: SiteCard[]): HomeCardConfig[] =>
  cards
    .filter((card) => HOME_SECTIONS[card.key])
    .map((card) => {
      return {
        key: card.key,
        title: card.title || '',
        entries:
          card.key === 'quick_entries'
            ? normalizeQuickEntries(card.style)
            : undefined,
        rankVariant: rankVariantOf(card),
        rankOrder: rankOrderOf(card),
      };
    });

const faviconUrl = (rawUrl: string) => {
  try {
    const u = new URL(rawUrl);
    return `${u.origin}/favicon.ico`;
  } catch {
    return '/favicon.svg';
  }
};

const friendLinkIcon = (item: FriendLink) => {
  const icon = typeof item.icon_url === 'string' ? item.icon_url.trim() : '';
  return icon || faviconUrl(item.url);
};

/** 音乐卡片上的四个入口：view 是进入音乐页后要打开的板块 */
const MUSIC_ENTRIES: Array<{ label: string; view: 'home' | 'radar' | 'recommend' | 'rank' }> = [
  { label: '每日推荐', view: 'home' },
  { label: '雷达歌单', view: 'radar' },
  { label: '推荐歌单', view: 'recommend' },
  { label: '排行榜单', view: 'rank' },
];

const goMusic = async (view: 'home' | 'radar' | 'recommend' | 'rank' = 'home') => {
  try {
    await router.push({ path: '/music', query: { view } });
  } catch {
    ElMessage.warning('跳转失败');
  }
};

let siteCardsFetchedAt = 0;
let siteCardsLoaded = false;
let siteCardsRequest: Promise<void> | null = null;
/** 上次已经拉过内容的卡片组合，用来判断要不要重新请求那批内容接口 */
let loadedContentKeys = '';
let pendingSystemContentSync = false;

const SYSTEM_CONTENT_KEYS = ['friend_links', 'group_chats', 'announcements', 'apps'] as const;
type SystemContentKey = (typeof SYSTEM_CONTENT_KEYS)[number];

const isSystemContentKey = (key: string): key is SystemContentKey =>
  (SYSTEM_CONTENT_KEYS as readonly string[]).includes(key);

const SYSTEM_CONTENT_LOADERS: Record<SystemContentKey, () => Promise<void>> = {
  friend_links: () =>
    getPublicFriendLinks()
      .then((items) => {
        friendLinks.value = items;
      })
      .catch(() => {
        friendLinks.value = [];
      }),
  group_chats: () =>
    getPublicGroupChats()
      .then((items) => {
        groupChats.value = items;
      })
      .catch(() => {
        groupChats.value = [];
      }),
  announcements: () =>
    getPublicAnnouncements()
      .then((items) => {
        announcements.value = items;
      })
      .catch(() => {
        announcements.value = [];
      }),
  apps: () =>
    getPublicApps()
      .then((items) => {
        publicApps.value = items;
      })
      .catch(() => {
        publicApps.value = [];
      }),
};

const loadSystemContent = async (keys: Iterable<SystemContentKey>) => {
  const unique = [...new Set(keys)];
  await Promise.all(unique.map((key) => SYSTEM_CONTENT_LOADERS[key]()));
};

const enabledSystemContentKeys = (cards: SiteCard[]): SystemContentKey[] => {
  const keys = new Set<SystemContentKey>();
  for (const card of cards) {
    if (isSystemContentKey(card.key)) keys.add(card.key);
  }
  return [...keys].sort();
};

const syncEnabledSystemContent = async () => {
  const keys = enabledSystemContentKeys(siteCards.value);
  const loaded = new Set(loadedContentKeys.split('|').filter(Boolean));
  const missing = keys.filter((key) => !loaded.has(key));
  loadedContentKeys = keys.join('|');
  if (missing.length) await loadSystemContent(missing);
};

const pendingContentKeys = new Set<SystemContentKey>();

const flushPendingContent = async () => {
  if (!pendingContentKeys.size) return;
  const requested = [...pendingContentKeys];
  pendingContentKeys.clear();
  const enabled = new Set(enabledSystemContentKeys(siteCards.value));
  const active = requested.filter((key) => enabled.has(key));
  if (active.length) await loadSystemContent(active);
};

const loadSiteCards = (force = false): Promise<void> => {
  if (!force && siteCardsLoaded && Date.now() - siteCardsFetchedAt < SITE_CONFIG_REFRESH_MS) {
    return Promise.resolve();
  }
  if (siteCardsRequest) return siteCardsRequest;
  siteCardsRequest = (async () => {
    try {
      // 「推荐」页签的信息卡片（公告 / 音乐 / 应用 / 链接 / 群聊）
      siteCards.value = await getPublicSiteCards('system');
    } catch {
      siteCardsLoaded = true;
      siteCardsFetchedAt = Date.now();
      return;
    }

    siteCardsLoaded = true;
    siteCardsFetchedAt = Date.now();
    await syncEnabledSystemContent();
  })().finally(() => {
    siteCardsRequest = null;
  });
  return siteCardsRequest;
};

const CONTENT_EVENT_CARD_KEY: Partial<Record<string, SystemContentKey>> = {
  'announcements:update': 'announcements',
  'links:update': 'friend_links',
  'groups:update': 'group_chats',
  'apps:update': 'apps',
};

const applySiteCardRows = (rows: SiteCard[]) => {
  const enabled = rows.filter((card) => Number(card.enabled) === 1);
  homeCards.value = toHomeCardConfigs(enabled.filter((card) => card.page === 'home'));
  cacheHomeCards(homeCards.value);
  homeCardsLoaded = true;
  homeCardsFetchedAt = Date.now();
  homeCardsReady.value = true;

  siteCards.value = enabled.filter((card) => card.page === 'system');
  siteCardsLoaded = true;
  siteCardsFetchedAt = Date.now();
  if (pageActive.value) {
    pendingSystemContentSync = false;
    void syncEnabledSystemContent();
  } else {
    pendingSystemContentSync = true;
  }
};

let observer: IntersectionObserver | null = null;

onMounted(() => {
  isActiveHome.value = true;
  loadSiteCards();
  loadHomeCards();
  updateGreeting();

  observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting && entry.boundingClientRect.top < 60) {
        layoutStore.setCustomTitleVisible(true);
      } else {
        layoutStore.setCustomTitleVisible(false);
      }
    },
    { threshold: 0, rootMargin: '-60px 0px 0px 0px' }
  );
  
  if (toolbarRef.value) {
    observer.observe(toolbarRef.value);
  }
});

onActivated(async () => {
  // Ensure header toggle only appears when HomeView is active
  isActiveHome.value = true;
  await Promise.all([loadSiteCards(), loadHomeCards()]);
  if (pendingSystemContentSync) {
    pendingSystemContentSync = false;
    await syncEnabledSystemContent();
  }
  await flushPendingContent();
  if (!observer && toolbarRef.value) {
    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting && entry.boundingClientRect.top < 60) {
          layoutStore.setCustomTitleVisible(true);
        } else {
          layoutStore.setCustomTitleVisible(false);
        }
      },
      { threshold: 0, rootMargin: '-60px 0px 0px 0px' }
    );
    observer.observe(toolbarRef.value);
  }
});

// 后台保存后只刷新受影响的配置或内容，不再清空整个页面的数据
watch(contentVersion, () => {
  if (contentEventType.value === 'site_cards:update') {
    const rows = Array.isArray(contentEventPayload.value)
      ? (contentEventPayload.value as SiteCard[])
      : null;
    if (rows) {
      applySiteCardRows(rows);
      return;
    }
    homeCardsFetchedAt = 0;
    siteCardsFetchedAt = 0;
    if (!pageActive.value) return;
    void Promise.all([loadSiteCards(true), loadHomeCards(true)]);
    return;
  }

  const key = CONTENT_EVENT_CARD_KEY[contentEventType.value];
  if (!key) return;
  pendingContentKeys.add(key);
  if (pageActive.value) void flushPendingContent();
});

onDeactivated(() => {
  // Hide custom header when leaving HomeView
  isActiveHome.value = false;
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  layoutStore.setCustomTitleVisible(false);
});

onUnmounted(() => {
  if (observer) {
    observer.disconnect();
  }
  layoutStore.setCustomTitleVisible(false);
});
</script>

<style scoped>
.home-view {
  padding: 20px;
  max-width: 1400px;
  margin: 0 auto;
}
.home-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.greeting-text {
  font-size: 20px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.device-tabs {
  position: relative;
  display: flex;
  gap: 0;
  background: var(--el-fill-color-light);
  border-radius: 9999px;
  padding: 6px;
}
.device-tab {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
  border-radius: 9999px;
  user-select: none;
}
.device-tab.active {
  color: var(--el-text-color-primary);
  font-weight: 600;
}
.tab-glider {
  position: absolute;
  top: 6px;
  left: 6px;
  height: calc(100% - 12px);
  background: var(--el-bg-color);
  border-radius: 9999px;
  transition: transform 0.25s ease;
  box-shadow: 0 4px 10px rgba(0,0,0,0.06);
}

.header-device-tabs {
  padding: 3px;
  background: var(--el-fill-color); /* Slightly different bg for header contrast if needed */
  transform: scale(0.85); /* Make it slightly smaller in header */
  transform-origin: center;
}

.header-device-tabs .tab-glider {
  top: 3px;
  left: 3px;
  height: calc(100% - 6px);
}

.mt-4 {
  margin-top: 20px;
}

/*
 * 板块间距统一在这里兜底：各板块原来一半用 margin-top、一半用 margin-bottom，
 * 后台任意调序时会出现两张贴死。统一补下边距，边距折叠保证不会翻倍。
 */
.home-view :deep(.home-section) {
  margin-bottom: 20px;
}

/* 统一探索页面所有卡片的圆角样式，与后台管理控制的 site-card 保持一致 (16px) */
.home-view :deep(.el-card),
.home-view :deep(.incident-card),
.home-view :deep(.chart-card) {
  border-radius: 16px !important;
  overflow: hidden;
}

.site-cards-row {
  margin-bottom: 24px;
  align-items: stretch;
}

.site-card-col {
  margin-bottom: 16px;
  display: flex;
}

.site-card {
  border-radius: 16px;
  overflow: hidden;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.site-card :deep(.el-card__header) {
  padding: 14px 16px;
}

.site-card :deep(.el-card__body) {
  padding: 14px 16px;
  flex: 1;
}

.site-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.accent-bar {
  width: 4px;
  height: 16px;
  border-radius: 4px;
  flex: 0 0 auto;
}

/* 卡片标题左侧的 4px 标记条：只保留克制的语义色点缀 */
.bg-yellow { background-color: var(--el-color-warning); }
.bg-green { background-color: var(--el-color-success); }
.bg-blue { background-color: var(--el-color-primary); }
.bg-red { background-color: var(--el-color-danger); }
.bg-purple { background-color: var(--el-color-info); }

.card-title {
  font-weight: 700;
  color: var(--el-text-color-primary);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.card-desc {
  color: var(--el-text-color-regular);
  line-height: 1.6;
}

.friend-links-grid {
  /* 用自适应网格：列宽随卡片宽度伸缩，能放几列就放几列，避免固定宽度导致右侧留空 */
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px 12px;
}

.friend-link-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  min-height: 44px;
  min-width: 0;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  text-decoration: none;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  transition: border-color 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.friend-link-item:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-text-color-primary);
  transform: translateY(-1px);
}

.friend-link-icon {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  object-fit: contain;
}

.friend-link-name {
  font-size: 13px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.group-chats-grid {
  /* 与「友接」保持一致：列宽自适应卡片宽度，能放几列放几列 */
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.group-chat-item {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  min-height: 44px;
  min-width: 0;
  box-sizing: border-box;
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  text-decoration: none;
  color: var(--el-text-color-regular);
  transition: border-color 0.15s ease, color 0.15s ease, transform 0.15s ease;
}

.group-chat-item:hover {
  border-color: var(--el-color-primary-light-5);
  color: var(--el-text-color-primary);
  transform: translateY(-1px);
}

.group-chat-item.is-disabled {
  cursor: default;
  opacity: 0.7;
}

.group-chat-item.is-disabled:hover {
  border-color: var(--el-border-color-lighter);
  color: var(--el-text-color-regular);
}

.group-chat-name {
  font-size: 13px;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.announcements-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.announcement-item {
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-bg-color);
}

.announcement-title {
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 6px;
}

.announcement-content {
  line-height: 1.7;
  color: var(--el-text-color-regular);
  font-size: 13px;
  padding: 0 !important;
  background-color: transparent !important;
  border: none !important;
  border-radius: 0 !important;
}

.apps-list {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  cursor: pointer;
}

.app-icon {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  object-fit: cover;
  display: block;
  transition: all 0.25s ease;
}

.app-icon:hover {
  transform: translateY(-2px) scale(1.05);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
}

.fallback-icon {
  color: var(--el-text-color-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--el-fill-color-light);
  padding: 6px;
  box-sizing: border-box;
}

.empty-text {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-placeholder);
  font-size: 14px;
}

@media (max-width: 768px) {
  .home-view {
    padding: 14px;
  }

  .site-cards-row {
    margin-bottom: 18px;
  }

  .site-card-col {
    margin-bottom: 12px;
  }

  .site-card :deep(.el-card__header) {
    padding: 12px 14px;
  }

  .site-card :deep(.el-card__body) {
    padding: 12px 14px;
  }

  .friend-link-item {
    padding: 6px 10px;
    width: 100%;
    flex-basis: 100%;
  }

  .group-chat-item {
    width: 100%;
    flex-basis: 100%;
  }

}

.music-card-wrapper {
  cursor: pointer;
}

/* 音乐卡片：标题沿用公共卡片头，正文做成「一句话说明 + 四个入口 + 插画」 */
.music-card-wrapper :deep(.el-card__header) {
  border-bottom: none !important;
  padding-bottom: 4px;
}

.music-card-wrapper :deep(.card-title) {
  font-size: 18px;
}

.music-card-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-height: 96px;
  cursor: pointer;
}

.music-card-copy {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.music-card-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.music-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.music-action-btn {
  padding: 6px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background-color: var(--el-bg-color);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.4;
  color: var(--el-text-color-regular);
  white-space: nowrap;
  cursor: pointer;
  transition: color 0.16s ease, background-color 0.16s ease, border-color 0.16s ease,
    transform 0.16s ease;
}

.music-action-btn:hover {
  color: var(--el-color-danger);
  border-color: color-mix(in srgb, var(--el-color-danger) 45%, transparent);
  background-color: color-mix(in srgb, var(--el-color-danger) 10%, transparent);
  transform: translateY(-1px);
}

/*
 * 插画固定在卡片内部（原来是绝对定位 + 负偏移，超出了卡片的 overflow:hidden 被裁掉）；
 * 尺寸随卡片走，窄屏先缩插画、再让说明文字换行。
 */
.music-card-img {
  flex: 0 0 auto;
  width: 104px;
  height: 104px;
  object-fit: contain;
  transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.music-card-wrapper:hover .music-card-img {
  transform: translateY(-3px) scale(1.06);
}

@media (max-width: 768px) {
  .music-card-content {
    min-height: 0;
    gap: 12px;
  }

  .music-card-img {
    width: 76px;
    height: 76px;
  }

  .music-card-desc {
    font-size: 12.5px;
  }

  .music-actions {
    gap: 8px;
  }

  .music-action-btn {
    padding: 5px 11px;
    font-size: 12px;
  }
}

@media (max-width: 420px) {
  .music-card-img {
    width: 58px;
    height: 58px;
  }
}

/* 右侧快速导航：默认只有圆点，悬停/选中时滑出文字，窄屏隐藏 */
.home-anchor-nav {
  position: fixed;
  right: 20px;
  top: 50%;
  z-index: 20;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.anchor-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 6px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.anchor-label {
  opacity: 0;
  transform: translateX(6px);
  transition: opacity 0.16s ease, transform 0.16s ease;
  pointer-events: none;
  white-space: nowrap;
}

.home-anchor-nav:hover .anchor-label,
.anchor-item.is-active .anchor-label {
  opacity: 1;
  transform: none;
}

.anchor-item.is-active {
  color: var(--el-color-primary);
}

.anchor-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
  background: var(--el-border-color);
  transition: background 0.16s ease, transform 0.16s ease;
}

.anchor-item:hover .anchor-dot {
  background: var(--el-text-color-secondary);
}

.anchor-item.is-active .anchor-dot {
  background: var(--el-color-primary);
  transform: scale(1.4);
}

@media (max-width: 1280px) {
  .home-anchor-nav {
    display: none;
  }
}
</style>
