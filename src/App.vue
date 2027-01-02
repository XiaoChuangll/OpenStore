<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { ElMessage } from 'element-plus';
import { useThemeStore } from './stores/theme';
import { useLayoutStore } from './stores/layout';
import { usePlayerStore } from './stores/player';
import { useRouter, useRoute } from 'vue-router';
import PlayerBar from './components/PlayerBar.vue';
import SidebarCardDeck from './components/SidebarCardDeck.vue';
import BugIcon from './components/BugIcon.vue';
import RankNavigation from './components/RankNavigation.vue';
import BrandMark from './components/BrandMark.vue';
import { waitForRouteChange } from './utils/route-change';
import { goBackOrHome } from './utils/route-scroll';
import { morphNavigate } from './utils/player-morph';
import {
  Moon, Sunny, ArrowLeft, ArrowDown, Compass, Refresh, Collection, Close, Edit, Opportunity,
  InfoFilled, CaretRight, Document, Grid, Trophy, TrendCharts, Histogram, Connection,
  Star, Medal, WarningFilled, Watch,
} from '@element-plus/icons-vue';
import { useAuthStore } from './stores/auth';
import { applyPageMeta, pageShareMeta } from './utils/page-share';
import { getCategories, type NextAppCategory } from './services/next-api';
import { CATEGORY_ICON_MAP } from './utils/category-icons';
import { isMaintenance, maintenanceEpoch } from './services/upstream-status';

const themeStore = useThemeStore();
const layoutStore = useLayoutStore();
const playerStore = usePlayerStore();
const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();

/**
 * 不需要上游数据的页面：文章 / 关于 / 登录 / 后台。
 * 维护提示条和顶栏「维护中」胶囊只在会用到上游数据的页面展示。
 * 注意匹配 route.matched：刷新时路由还没解析完，此时不能先冒出维护提示。
 */
const NO_UPSTREAM_PREFIXES = ['/articles', '/about', '/login', '/admin'];
const showMaintenanceUi = computed(
  () =>
    route.matched.length > 0 &&
    isMaintenance.value &&
    !NO_UPSTREAM_PREFIXES.some((p) => route.path === p || route.path.startsWith(`${p}/`))
);

/** 路由默认标题：视图还没挂载时先用它兜底，避免刷新时顶栏标题先空一下 */
const ROUTE_TITLES: Record<string, string> = {
  home: '首页',
  music: '音乐',
  player: '播放器',
  apps: '应用',
  'next-app-detail': '应用详情',
  'watch-apps': '手表应用',
  'watch-app-detail': '手表应用详情',
  'app-card-detail': '应用详情',
  'app-cards': '应用卡片',
  updates: '更新',
  'updates-app-detail': '更新详情',
  topics: '专题',
  'topic-detail': '专题详情',
  'app-dashboard': '应用看板',
  'total-rank': '总榜',
  'growth-rank': '飙升榜',
  'rising-rank': '新星榜',
  'history-rank': '历史榜',
  'daily-kings-rank': '下载王',
  'non-huawei-rank': '第三方',
  'rating-rank': '评分榜',
  'reputation-rank': '口碑榜',
  'system-status': '系统状态',
  'invite-test': '邀测',
  'invite-test-detail': '邀测详情',
  articles: '文章',
  'article-detail': '文章详情',
  submission: '投稿',
  about: '关于',
  login: '登录',
  'admin-login': '登录',
  'admin-dashboard': '后台',
  'admin-feedbacks': '后台',
  'admin-settings': '后台',
  'admin-seo': '后台',
  'not-found': '未找到'
};

const headerTitle = computed(
  () => layoutStore.pageTitle || ROUTE_TITLES[String(route.name || '')] || ''
);

const isMobileMenuOpen = ref(false);
const isAuthed = computed(() => authStore.isLoggedIn());

/*
 * 应用挂载时路由还没完成首次解析，此时 route.path 还是默认的 '/'，
 * 直接按它渲染就会先画一次前台外壳。首屏先用真实地址判断，等路由就绪后交回 route.path。
 */
const initialPath = window.location.pathname;
const routerReady = ref(false);
router.isReady().then(() => {
  routerReady.value = true;
});
const shellPath = computed(() => (routerReady.value ? route.path : initialPath));

// 后台管理页的侧边栏需要独立固定滚动
const isAdminDashboard = computed(() => shellPath.value.startsWith('/admin/dashboard'));
/** 后台页面不展示前台侧栏（后台有自己的侧边栏/顶栏导航） */
const isAdminRoute = computed(() => shellPath.value.startsWith('/admin'));
/** 四个榜单页共用一条页签条 */
const isRankRoute = computed(() => shellPath.value.startsWith('/rank'));
/** 音乐页 / 播放页是「播放态」页面，不展示侧栏 */
const isMusicRoute = computed(() => shellPath.value === '/music');
const isPlaybackRoute = computed(() => isMusicRoute.value || shellPath.value === '/player');
const isPlayerPage = computed(() => shellPath.value === '/player');
const isWatchRoute = computed(
  () =>
    shellPath.value === '/watch-apps' ||
    shellPath.value.startsWith('/watch-apps/') ||
    shellPath.value === '/miaomiao/wearable' ||
    shellPath.value.startsWith('/miaomiao/wearable/')
);

/** 前台侧栏：只在非后台、非播放态显示 */
const showRail = computed(() => !isAdminRoute.value && !isPlaybackRoute.value);

/** 迷你播放条：桌面端所有前台页面通用；移动端只在音乐页出现 */
const showPlayerBar = computed(
  () =>
    !isAdminRoute.value &&
    shellPath.value !== '/player' &&
    (isDesktopViewport.value || isMusicRoute.value)
);

// 播放页强制深色并使用透明 theme-color。
const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
const defaultThemeColor = themeColorMeta?.getAttribute('content') || '#409EFF';

watch(isPlayerPage, (onPlayerPage) => {
  themeStore.setForcedDark(onPlayerPage);
  document.documentElement.classList.toggle('is-player-page', onPlayerPage);
  themeColorMeta?.setAttribute('content', onPlayerPage ? 'transparent' : defaultThemeColor);
}, { immediate: true });

/*
 * 左侧导航（Qmart 式分组侧栏）。分组与 OpenStore 原有入口一一对应，
 * 只换布局不换功能：探索 / 应用 / 专题 / 更新 + 榜单 + 更多。
 */
interface RailItem { path: string; label: string; icon: any; match: (p: string) => boolean }
const railBrowseGroup: { label: string; items: RailItem[] } = {
  label: '浏览',
  items: [
    { path: '/', label: '探索', icon: Compass, match: (p) => p === '/' },
    { path: '/apps', label: '应用', icon: Grid, match: (p) => p === '/apps' || p.startsWith('/apps/') || p === '/app-cards' || p.startsWith('/app/') || p === '/dashboard' },
    { path: '/watch-apps', label: '手表专区', icon: Watch, match: (p) => p === '/watch-apps' || p.startsWith('/watch-apps/') || p === '/miaomiao/wearable' || p.startsWith('/miaomiao/wearable/') },
    { path: '/topics', label: '专题', icon: Collection, match: (p) => p === '/topics' || p.startsWith('/topics/') },
    { path: '/updates', label: '更新', icon: Refresh, match: (p) => p === '/updates' || p.startsWith('/updates/') },
  ],
};
const railRankGroup: { label: string; items: RailItem[] } = {
  label: '榜单',
  items: [
    { path: '/rank/total', label: '总榜', icon: Trophy, match: (p) => p === '/rank/total' },
    { path: '/rank/growth', label: '飙升榜', icon: TrendCharts, match: (p) => p === '/rank/growth' },
    { path: '/rank/rising', label: '新星榜', icon: Opportunity, match: (p) => p === '/rank/rising' },
    { path: '/rank/history', label: '下载量', icon: Histogram, match: (p) => p === '/rank/history' },
    { path: '/rank/daily-kings', label: '下载王', icon: Sunny, match: (p) => p === '/rank/daily-kings' },
    { path: '/rank/non-huawei', label: '第三方', icon: Connection, match: (p) => p === '/rank/non-huawei' },
    { path: '/rank/rating', label: '评分榜', icon: Star, match: (p) => p === '/rank/rating' },
    { path: '/rank/reputation', label: '口碑榜', icon: Medal, match: (p) => p === '/rank/reputation' },
  ],
};
const railMoreGroup: { label: string; items: RailItem[] } = {
  label: '更多',
  items: [
    { path: '/articles', label: '文章', icon: Document, match: (p) => p === '/articles' || p.startsWith('/articles/') },
    { path: '/invite-test', label: '邀测', icon: BugIcon, match: (p) => p === '/invite-test' },
    { path: '/about', label: '关于', icon: InfoFilled, match: (p) => p === '/about' },
  ],
};
/** 桌面侧栏顶部：浏览 + 榜单，应用分类跟在后面，更多固定在底部 */
const railTopGroups = [railBrowseGroup, railRankGroup];

const isActiveNav = (item: RailItem) => item.match(route.path);

/** 移动端弹出菜单的次级入口 */
const subDockItems = [
  { path: '/submit', label: '投稿', icon: Edit },
  { path: '/articles', label: '文章', icon: Document },
  { path: '/invite-test', label: '邀测', icon: BugIcon },
  { path: '/about', label: '关于', icon: InfoFilled },
];

/** 移动端当前栏目（用于弹出菜单高亮 / 触发按钮图标） */
const activeTab = computed(() => {
  if (shellPath.value.startsWith('/articles')) return '/articles';
  if (isWatchRoute.value) return '/watch-apps';
  return shellPath.value;
});

/** 移动端紧凑按钮里唱片外圈的进度环 */
const radius = 14;
const circumference = 2 * Math.PI * radius;
const strokeDashoffset = computed(() => {
  if (!playerStore.duration) return circumference;
  const progress = playerStore.currentTime / playerStore.duration;
  return circumference - progress * circumference;
});

/** 桌面宽度：迷你播放条只在桌面端出现 */
const isDesktopViewport = ref(true);
const syncViewport = () => {
  isDesktopViewport.value = window.innerWidth > 768;
};

const themeIcon = computed(() => (themeStore.isDark ? Moon : Sunny));

const activeIcon = computed(() => {
  if (isWatchRoute.value) return Watch;
  switch (route.path) {
    case '/apps': return Grid;
    case '/topics': return Collection;
    case '/updates': return Refresh;
    case '/submit': return Edit;
    case '/articles': return Document;
    case '/about': return InfoFilled;
    default: return Compass;
  }
});

const closeMobileMenu = () => {
  isMobileMenuOpen.value = false;
};

const navigateTo = (path: string) => {
  router.push(path);
  closeMobileMenu();
};

/* ── 应用分类：侧栏展示数量最多的前几个分类（带数量胶囊） ── */
const railCategories = ref<NextAppCategory[]>([]);

const categoryIcon = (name: string) => CATEGORY_ICON_MAP[name] ?? Grid;

const loadRailCategories = async () => {
  try {
    const { data } = await getCategories();
    railCategories.value = (data || []).slice(0, 6);
  } catch {
    railCategories.value = [];
  }
};

const goCategory = (cat: NextAppCategory) => {
  router.push({ path: '/apps', query: { category: cat.name } });
  closeMobileMenu();
};

const isActiveCategory = (cat: NextAppCategory) =>
  route.path === '/apps' && route.query.category === cat.name;

const toggleMobileMenu = (event?: Event) => {
  event?.stopPropagation();
  isMobileMenuOpen.value = !isMobileMenuOpen.value;
};

/*
 * 顶栏滚动联动：内容滚进顶栏区域时，顶栏起毛玻璃 + 发丝底边。
 */
const isHeaderScrolled = ref(false);
let headerScrollRaf = 0;

const syncHeaderScrolled = () => {
  headerScrollRaf = 0;
  isHeaderScrolled.value = window.scrollY > 2;
};

const handleGlobalScroll = () => {
  if (isMobileMenuOpen.value) closeMobileMenu();
  if (!headerScrollRaf) {
    headerScrollRaf = window.requestAnimationFrame(syncHeaderScrolled);
  }
};

const handleTouchMove = () => {
  if (isMobileMenuOpen.value) closeMobileMenu();
};

const mobileMenuRef = ref<HTMLElement | null>(null);
const mobileTriggerRef = ref<HTMLElement | null>(null);

const handleWindowClick = (event: Event) => {
  if (!isMobileMenuOpen.value) return;
  const target = event.target as HTMLElement;
  const isClickInsideMenu = mobileMenuRef.value?.contains(target);
  const isClickInsideTrigger = mobileTriggerRef.value?.contains(target);
  if (!isClickInsideMenu && !isClickInsideTrigger) closeMobileMenu();
};

watch(isMobileMenuOpen, (isOpen) => {
  if (isOpen) {
    nextTick(() => {
      window.addEventListener('touchmove', handleTouchMove, { passive: true });
      window.addEventListener('click', handleWindowClick);
      window.addEventListener('touchstart', handleWindowClick, { passive: true });
    });
  } else {
    window.removeEventListener('touchmove', handleTouchMove);
    window.removeEventListener('click', handleWindowClick);
    window.removeEventListener('touchstart', handleWindowClick);
  }
});

onMounted(() => {
  window.addEventListener('scroll', handleGlobalScroll, { passive: true });
  syncViewport();
  window.addEventListener('resize', syncViewport);
  syncHeaderScrolled();
  loadRailCategories();
});

onUnmounted(() => {
  window.removeEventListener('resize', syncViewport);
  window.removeEventListener('scroll', handleGlobalScroll);
  if (headerScrollRaf) window.cancelAnimationFrame(headerScrollRaf);
  window.removeEventListener('touchmove', handleTouchMove);
  window.removeEventListener('click', handleWindowClick);
  window.removeEventListener('touchstart', handleWindowClick);
});

watch(
  () => [route.fullPath, route.meta.title, route.query.title],
  () => {
    const isDetailPage = /^\/(topics|articles)\/[^/]+$/.test(route.path);
    const hideHeaderTitle = isDetailPage || route.path === '/player';
    const title = hideHeaderTitle ? '' : ((route.query.title as string) || (route.meta.title as string) || 'OpenStore');
    const isRoot = [
      '/',
      '/apps',
      '/watch-apps',
      '/miaomiao/wearable',
      '/updates',
      '/topics',
      '/submit',
      '/articles',
      '/about',
    ].includes(route.path);
    const isRankPage = route.path.startsWith('/rank');
    layoutStore.setPageInfo(title, !isRoot, isRankPage ? () => router.push('/') : () => goBackOrHome(router));
    nextTick(syncHeaderScrolled);
  },
  { immediate: true }
);

const goAdminLogin = () => {
  router.push('/admin/login');
};

watch(pageShareMeta, () => {
  applyPageMeta({
    path: route.path,
    fullPath: route.fullPath,
    query: route.query as Record<string, any>,
    meta: route.meta as Record<string, any>,
  });
});

const handleBack = () => {
  if (isPlayerPage.value) {
    void morphNavigate('fromPlayer', async () => {
      const navigated = waitForRouteChange(router);
      layoutStore.backAction();
      await navigated;
    });
    return;
  }
  layoutStore.backAction();
};

const goAdminDashboard = async () => {
  await router.push('/admin/dashboard');
};

const handleThemeToggle = () => {
  themeStore.toggleTheme();
  const modeText = themeStore.preference === 'dark' ? '深色模式' : '浅色模式';
  ElMessage({ message: `已切换至${modeText}`, type: 'success', duration: 1500 });
};

const handleAdminCommand = async (command: 'dashboard' | 'logout') => {
  if (command === 'dashboard') {
    await goAdminDashboard();
    return;
  }
  authStore.logout();
  window.location.reload();
};
</script>

<template>
  <el-container class="layout-container" :class="{ 'has-rail': showRail, 'is-player': isPlayerPage }">
    <!-- 左侧导航（Qmart 式固定侧栏，仅前台） -->
    <aside v-if="showRail" class="store-rail">
      <!-- 品牌位即「隐藏式」登录入口：未登录点进后台登录，已登录点开后台菜单 -->
      <el-dropdown
        v-if="isAuthed"
        class="rail-brand-wrap"
        trigger="click"
        @command="handleAdminCommand"
      >
        <div class="rail-brand rail-brand--clickable" role="button" tabindex="0">
          <span class="rail-brand-mark"><img src="/favicon.svg" alt="" class="rail-brand-logo" /></span>
          <span class="rail-brand-name">OpenStore</span>
        </div>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="dashboard">进入后台</el-dropdown-item>
            <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <div
        v-else
        class="rail-brand rail-brand--clickable"
        role="button"
        tabindex="0"
        @click="goAdminLogin"
        @keydown.enter.prevent="goAdminLogin"
        @keydown.space.prevent="goAdminLogin"
      >
        <span class="rail-brand-mark"><img src="/favicon.svg" alt="" class="rail-brand-logo" /></span>
        <span class="rail-brand-name">OpenStore</span>
      </div>

      <nav class="rail-nav">
        <div v-for="group in railTopGroups" :key="group.label" class="rail-group">
          <div class="rail-label">{{ group.label }}</div>
          <button
            v-for="item in group.items"
            :key="item.path"
            class="rail-item"
            :class="{ 'is-active': isActiveNav(item) }"
            @click="navigateTo(item.path)"
          >
            <el-icon :size="18" class="rail-icon"><component :is="item.icon" /></el-icon>
            <span class="rail-text">{{ item.label }}</span>
          </button>
        </div>

        <!-- 应用分类：展示应用数量最多的前几个分类，后面带数量胶囊 -->
        <div v-if="railCategories.length > 0" class="rail-group">
          <div class="rail-label">应用分类</div>
          <div class="rail-cats">
            <button
              v-for="cat in railCategories"
              :key="cat.name"
              class="rail-cat"
              :class="{ 'is-active': isActiveCategory(cat) }"
              @click="goCategory(cat)"
            >
              <el-icon :size="17" class="rail-icon"><component :is="categoryIcon(cat.name)" /></el-icon>
              <span class="rail-cat-name">{{ cat.name }}</span>
              <span class="rail-cat-count">{{ cat.count }}</span>
            </button>
          </div>
        </div>
      </nav>

      <!-- 更多：固定在侧栏底部 -->
      <div class="rail-more">
        <div class="rail-label">{{ railMoreGroup.label }}</div>
        <button
          v-for="item in railMoreGroup.items"
          :key="item.path"
          class="rail-item"
          :class="{ 'is-active': isActiveNav(item) }"
          @click="navigateTo(item.path)"
        >
          <el-icon :size="18" class="rail-icon"><component :is="item.icon" /></el-icon>
          <span class="rail-text">{{ item.label }}</span>
        </button>
      </div>

      <!-- 系统状态紧凑条：放在「更多」分组下方、投稿上方 -->
      <div class="rail-status-wrap">
        <SidebarCardDeck />
      </div>

      <div class="rail-footer">
        <button class="rail-action" @click="navigateTo('/submit')">
          <el-icon :size="16"><Edit /></el-icon>
          <span>投稿</span>
        </button>
        <!-- 深浅切换：点击切换，图标跟着状态变 -->
        <button
          type="button"
          class="rail-theme"
          :aria-label="themeStore.isDark ? '切换为浅色模式' : '切换为深色模式'"
          :title="themeStore.isDark ? '切换为浅色模式' : '切换为深色模式'"
          @click="handleThemeToggle"
        >
          <el-icon :size="16"><component :is="themeIcon" /></el-icon>
        </button>
      </div>
    </aside>

    <!-- 保留 el-header 以维持 el-container 纵向布局 -->
    <el-header v-show="!isPlayerPage" class="header" :class="{ 'is-header-scrolled': isHeaderScrolled }">
      <div class="header-left">
        <el-button
          v-if="layoutStore.showBackButton"
          link
          @click="handleBack"
          class="back-btn"
        >
          <el-icon :size="22"><ArrowLeft /></el-icon>
        </el-button>
        <!-- 登录入口放在左侧品牌区：未登录点击进后台登录，已登录点开后台菜单；
             前台桌面端由左侧栏承载品牌，顶栏这块隐藏以避免重复 -->
        <el-dropdown v-else-if="isAuthed" trigger="click" @command="handleAdminCommand" class="header-brand">
          <div class="logo-container is-clickable" role="button" tabindex="0">
            <BrandMark class="logo-icon mr-2" :size="26" />
            <span class="app-title">OpenStore</span>
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="dashboard">进入后台</el-dropdown-item>
              <el-dropdown-item divided command="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
        <div
          v-else
          class="header-brand logo-container is-clickable"
          role="button"
          tabindex="0"
          @click="goAdminLogin"
          @keydown.enter.prevent="goAdminLogin"
          @keydown.space.prevent="goAdminLogin"
        >
          <BrandMark class="logo-icon mr-2" :size="26" />
          <span class="app-title">OpenStore</span>
        </div>
      </div>

      <div class="header-center">
        <transition name="fade-slide">
          <span v-if="!layoutStore.showCustomTitle" class="page-title">
            {{ headerTitle }}
            <span v-if="showMaintenanceUi" class="header-maintenance">维护中</span>
          </span>
        </transition>
        <div id="header-teleport-target" class="header-teleport-target"></div>
      </div>

      <div class="header-right">
        <el-button
          v-if="!isPlayerPage"
          class="header-theme-toggle"
          :class="{ 'is-admin': isAdminRoute, 'is-no-rail': !showRail }"
          :icon="themeIcon"
          circle
          @click="handleThemeToggle"
        />
      </div>
    </el-header>

    <!-- 播放页收起按钮 -->
    <button
      v-if="isPlayerPage && layoutStore.showBackButton"
      type="button"
      class="player-back"
      aria-label="收起播放页"
      title="收起"
      @click="handleBack"
    >
      <el-icon :size="22"><ArrowDown /></el-icon>
    </button>

    <el-main class="main-content" :class="{ 'main-content--overflow-visible': isAdminDashboard, 'main-content--player': isPlayerPage }">
      <div v-if="showMaintenanceUi" class="upstream-banner">
        <el-icon><WarningFilled /></el-icon>
        <span>服务正在维护，部分数据可能暂时不可用，请稍后再试</span>
      </div>
      <div v-if="isRankRoute" class="rank-nav-shell">
        <RankNavigation />
      </div>
      <router-view v-slot="{ Component }">
        <keep-alive
          include="HomeView,MusicView,PlayerView,AppsView,WatchAppsView,WatchAppDetailView,UpdatesView,TopicView,TotalRankView,GrowthRankView,NewStarRankView,DailyKingsView,HistoryRankView,NonHuaweiRankView,RatingRankView,ReputationRankView,InviteTestView,AppCardView,ArticlesView,AboutView,SubmissionView,SystemStatusView,ArticleDetailView,TopicDetailView,UpdatesAppDetailView,AppDashboardView,NextAppDetailView"
          :max="30"
        >
          <component :is="Component" :key="`${route.path}::${maintenanceEpoch}`" />
        </keep-alive>
      </router-view>
    </el-main>

    <!-- 迷你播放条 -->
    <PlayerBar v-if="showPlayerBar" />

    <!-- 移动端导航（右下角紧凑按钮 + 弹出菜单，保持原版样式） -->
    <div
      v-if="!isAdminRoute && !isPlaybackRoute"
      class="mobile-nav-container"
      :class="{ 'is-above-bar': showPlayerBar }"
    >
      <!-- Popup Menu -->
      <transition name="mobile-menu-fade">
        <div v-if="isMobileMenuOpen" ref="mobileMenuRef" class="mobile-menu-popup">
          <div class="mobile-nav-item" :class="{ active: activeTab === '/' }" @click="navigateTo('/')">
            <el-icon :size="20"><Compass /></el-icon>
            <span class="mobile-nav-label">探索</span>
          </div>
          <div class="mobile-nav-item" :class="{ active: activeTab === '/apps' }" @click="navigateTo('/apps')">
            <el-icon :size="20"><Grid /></el-icon>
            <span class="mobile-nav-label">应用</span>
          </div>
          <div class="mobile-nav-item" :class="{ active: activeTab === '/watch-apps' }" @click="navigateTo('/watch-apps')">
            <el-icon :size="20"><Watch /></el-icon>
            <span class="mobile-nav-label">手表</span>
          </div>
          <div class="mobile-nav-item" :class="{ active: activeTab === '/topics' }" @click="navigateTo('/topics')">
            <el-icon :size="20"><Collection /></el-icon>
            <span class="mobile-nav-label">专题</span>
          </div>
          <div class="mobile-nav-item" :class="{ active: activeTab === '/updates' }" @click="navigateTo('/updates')">
            <el-icon :size="20"><Refresh /></el-icon>
            <span class="mobile-nav-label">更新</span>
          </div>

          <div class="mobile-menu-divider"></div>

          <div
            v-for="item in subDockItems"
            :key="item.path"
            class="mobile-nav-item"
            :class="{ active: activeTab === item.path }"
            @click="navigateTo(item.path)"
          >
            <el-icon :size="20"><component :is="item.icon" /></el-icon>
            <span class="mobile-nav-label">{{ item.label }}</span>
          </div>
        </div>
      </transition>

      <div
        class="mobile-trigger-btn"
        :class="{ 'has-player': playerStore.currentTrack && !isDesktopViewport }"
        @click="toggleMobileMenu"
        ref="mobileTriggerRef"
      >
        <div
          class="trigger-logo player-trigger"
          v-if="playerStore.currentTrack && !isDesktopViewport"
          @click.stop="playerStore.togglePlay()"
        >
          <svg class="progress-ring" width="32" height="32">
            <circle
              class="progress-ring__circle"
              stroke="var(--el-color-primary)"
              stroke-width="2"
              fill="transparent"
              r="14"
              cx="16"
              cy="16"
              :style="{ strokeDasharray: `${circumference} ${circumference}`, strokeDashoffset: strokeDashoffset }"
            />
          </svg>
          <div class="mini-cover-wrapper">
            <img :src="playerStore.currentTrack.al?.picUrl || playerStore.currentTrack.album?.picUrl || playerStore.currentTrack.picUrl" class="mini-cover" :class="{ spinning: playerStore.isPlaying }" />
            <div class="play-status-icon" v-if="!playerStore.isPlaying">
              <el-icon :size="12"><CaretRight /></el-icon>
            </div>
          </div>
        </div>

        <div class="trigger-logo" v-else>
          <el-icon :size="20" class="current-tab-icon"><component :is="activeIcon" /></el-icon>
        </div>

        <div class="trigger-divider"></div>
        <div class="trigger-icon">
          <el-icon :size="20">
            <Close v-if="isMobileMenuOpen" />
            <svg v-else viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" width="20" height="20">
              <path fill="currentColor" d="M160 448h704a32 32 0 0 1 0 64H160a32 32 0 0 1 0-64zm0-256h704a32 32 0 0 1 0 64H160a32 32 0 0 1 0-64zm0 512h704a32 32 0 0 1 0 64H160a32 32 0 0 1 0-64z"></path>
            </svg>
          </el-icon>
        </div>
      </div>
    </div>
  </el-container>
</template>

<style scoped>
.layout-container {
  min-height: 100vh;
  transition: background-color 0.3s, color 0.3s;
  position: relative;
}

.main-content {
  padding-bottom: 100px; /* 给迷你播放条留位置 */
}

.main-content--player {
  padding: 0;
  overflow-x: hidden;
}

/* 维护提示条：后台手动开启或上游连续 5xx 时出现，维护结束自动消失 */
.upstream-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  width: calc(100% - 40px);
  max-width: 1400px;
  margin: 12px auto 0;
  padding: 10px 14px;
  border: 1px solid color-mix(in srgb, var(--el-color-warning) 35%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--el-color-warning) 12%, transparent);
  color: var(--el-color-warning);
  font-size: 13px;
  line-height: 1.4;
}

.rank-nav-shell {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px 20px 0;
}

@media (max-width: 768px) {
  .rank-nav-shell {
    padding: 16px 12px 0;
  }
}

.main-content--overflow-visible {
  overflow: visible;
  padding-bottom: 0;
}

/* ===================== 左侧导航栏 ===================== */
.store-rail {
  position: fixed;
  inset: 0 auto 0 0;
  width: 236px;
  background: var(--el-fill-color-lighter);
  border-right: 1px solid var(--el-border-color);
  display: flex;
  flex-direction: column;
  z-index: 1600;
}

.rail-brand {
  height: 60px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  gap: 11px;
  box-sizing: border-box;
  flex: none;
}

.rail-brand-wrap {
  display: block;
  width: 100%;
  flex: none;
}

.rail-brand--clickable {
  cursor: pointer;
  transition: background 0.14s ease;
}

.rail-brand--clickable:hover {
  background: var(--el-fill-color-light);
}

/* 品牌图标做成「应用图标」样式的小方块，比裸 SVG 更有质感 */
.rail-brand-mark {
  width: 32px;
  height: 32px;
  flex: none;
  display: grid;
  place-items: center;
}

.rail-brand-logo {
  width: 100%;
  height: 100%;
  display: block;
}

.rail-brand-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.4px;
  color: var(--el-text-color-primary);
}

.rail-nav {
  flex: 1 1;
  overflow-y: auto;
  padding: 10px 10px 18px;
  border-top: 1px solid var(--el-border-color-light);
}

.rail-group {
  margin-bottom: 18px;
}

.rail-label {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--el-text-color-placeholder);
  padding: 0 10px 8px;
  letter-spacing: 0.08em;
}

.rail-item {
  position: relative;
  width: 100%;
  min-height: 38px;
  padding: 0 10px;
  border: 0;
  border-radius: 9px;
  display: flex;
  align-items: center;
  gap: 11px;
  color: var(--el-text-color-secondary);
  font-size: 13.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
  margin-bottom: 2px;
  text-align: left;
  background: transparent;
}

.rail-item:hover {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

.rail-item.is-active {
  background: color-mix(in srgb, var(--el-color-primary) 10%, transparent);
  color: var(--el-color-primary);
  font-weight: 600;
}

/* 选中项左侧的蓝色小竖条，比整块高亮更克制 */
.rail-item.is-active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 18px;
  border-radius: 0 3px 3px 0;
  background: var(--el-color-primary);
}

.rail-icon {
  opacity: 0.8;
  transition: opacity 0.14s ease;
}

.rail-item:hover .rail-icon,
.rail-item.is-active .rail-icon {
  opacity: 1;
}

/* ── 应用分类列表：每项带数量胶囊 ── */
.rail-cats {
  display: flex;
  flex-direction: column;
}

.rail-cat {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--el-text-color-secondary);
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}

.rail-cat:hover {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

.rail-cat:hover .rail-icon,
.rail-cat.is-active .rail-icon {
  opacity: 1;
}

.rail-cat.is-active {
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 8%, transparent);
  font-weight: 600;
}

.rail-cat-name {
  flex: 1 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rail-cat-count {
  flex: none;
  font-size: 11px;
  line-height: 1;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color);
  padding: 3px 7px;
  border-radius: 999px;
}

.rail-cat.is-active .rail-cat-count {
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 14%, transparent);
}

/* ── 系统状态（「更多」分组下方） ── */
.rail-status-wrap {
  flex: none;
  padding: 4px 10px 0;
}

/* ── 更多（固定在侧栏底部，上方用虚线分隔） ── */
.rail-more {
  flex: none;
  padding: 10px 10px 4px;
  border-top: 1px dashed var(--el-border-color);
}

.rail-footer {
  padding: 12px;
  border-top: 1px solid var(--el-border-color);
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}

.rail-footer .rail-action {
  flex: 1 1 auto;
  width: auto;
}

.rail-theme {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  transition: background 0.14s ease, color 0.14s ease;
}

.rail-theme:hover {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

.rail-action {
  width: 100%;
  height: 36px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
  font-size: 13px;
  transition: background 0.14s ease, color 0.14s ease;
}

.rail-action:hover {
  background: var(--el-fill-color);
  color: var(--el-text-color-primary);
}

/* 侧栏可见时，顶栏与内容整体右移；桌面端隐藏顶栏品牌，避免与侧栏品牌重复 */
@media (min-width: 769px) {
  /* 桌面端深浅切换在侧栏底部，顶栏这个只留给窄屏 */
  .header-theme-toggle {
    display: none;
  }
  .header-theme-toggle.is-admin,
  .header-theme-toggle.is-no-rail {
    display: inline-flex;
  }
  .layout-container.has-rail .header {
    margin-left: 236px;
  }
  .layout-container.has-rail .main-content {
    margin-left: 236px;
  }
  .layout-container.has-rail .header-brand {
    display: none !important;
  }
}

/* ===================== 顶栏 ===================== */
.header {
  --header-blur: 16px;
  --header-fade: 12px;
  background-color: transparent;
  -webkit-backdrop-filter: blur(0px) saturate(100%);
  backdrop-filter: blur(0px) saturate(100%);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  transition:
    background-color 300ms ease-out,
    -webkit-backdrop-filter 300ms ease-out,
    backdrop-filter 300ms ease-out;
  padding: 0 16px;
  position: sticky;
  top: 0;
  z-index: 1500;
  height: 60px;
}

.header.is-header-scrolled {
  background-color: color-mix(in srgb, var(--el-bg-color) 78%, transparent);
  -webkit-backdrop-filter: blur(var(--header-blur)) saturate(140%);
  backdrop-filter: blur(var(--header-blur)) saturate(140%);
}

.header::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 100%;
  height: var(--header-fade);
  pointer-events: none;
  opacity: 0;
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.85), rgba(0, 0, 0, 0));
  mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.85), rgba(0, 0, 0, 0));
  transition: opacity 300ms ease-out;
}

.header.is-header-scrolled::after {
  opacity: 1;
}

@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .header.is-header-scrolled {
    background-color: var(--el-bg-color);
  }
  .header::after {
    display: none;
  }
}

.player-back {
  position: fixed;
  top: max(10px, env(safe-area-inset-top));
  left: max(10px, env(safe-area-inset-left));
  z-index: 1600;
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--el-text-color-primary);
  opacity: 0.82;
  cursor: pointer;
  transition:
    color 0.18s ease,
    opacity 0.18s ease,
    transform 0.18s ease;
}

.player-back:hover {
  opacity: 1;
  color: var(--el-color-primary);
}

.player-back:active {
  transform: scale(0.9);
}

.header-left {
  display: flex;
  align-items: center;
  min-width: 40px;
}

.header-center {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  display: grid;
  place-items: center;
  height: 100%;
  pointer-events: none;
}

/* 顶栏常驻的维护标记 */
.header-maintenance {
  display: inline-block;
  margin-left: 8px;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
  vertical-align: middle;
  color: var(--el-color-warning);
  background: color-mix(in srgb, var(--el-color-warning) 16%, transparent);
}

.header-center > * {
  grid-area: 1 / 1;
  pointer-events: auto;
}

.header-teleport-target {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  width: 100%;
}

.header-right {
  display: flex;
  align-items: center;
  min-width: 40px;
  justify-content: flex-end;
  gap: 10px;
}

.back-btn {
  padding: 0;
  height: auto;
  color: var(--el-text-color-primary);
}

.logo-container {
  display: flex;
  align-items: center;
  border-radius: 8px;
  padding: 4px 6px;
  margin-left: -6px;
  transition: background-color 0.2s;
}

.logo-container.is-clickable {
  cursor: pointer;
}

.logo-container.is-clickable:hover {
  background-color: var(--el-fill-color);
}

.logo-container:focus-visible {
  outline: 2px solid var(--el-color-primary-light-5);
  outline-offset: 2px;
}

.app-title {
  font-size: 1.0625rem;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.logo-icon {
  color: var(--el-text-color-primary);
  transition: color 0.3s;
}

.mr-2 {
  margin-right: 8px;
}

/* ===================== 移动端导航（右下角紧凑按钮 + 弹出菜单，保持原版样式） ===================== */
.mobile-nav-container {
  display: none;
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 2100;
}

@media (max-width: 768px) {
  .store-rail {
    display: none;
  }
  .mobile-nav-container {
    display: block;
  }
  /*
    窄屏把顶栏从 sticky 改成 fixed：
    iOS 上 sticky 顶栏在滚动/回弹过程中会跟着内容轻微位移，fixed 则始终钉在视口顶部。
    改成 fixed 后它脱离文档流，用容器的 padding-top 补回原来的高度，布局不变。
  */
  .header {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
  }
  .layout-container {
    padding-top: 60px;
  }

  .layout-container.is-player {
    padding-top: 0;
  }
}

.mobile-nav-container.is-above-bar {
  bottom: 92px;
}

.mobile-trigger-btn {
  display: flex;
  align-items: center;
  background-color: color-mix(in srgb, var(--el-bg-color) 80%, transparent);
  backdrop-filter: blur(20px);
  border: 1px solid var(--el-border-color);
  border-radius: 30px;
  padding: 8px 16px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.mobile-trigger-btn:active {
  transform: scale(0.95);
}

.mobile-trigger-btn.has-player {
  padding-left: 8px;
}

.trigger-logo {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-primary);
}

.player-trigger {
  position: relative;
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.progress-ring {
  position: absolute;
  top: 0;
  left: 0;
  transform: rotate(-90deg);
  pointer-events: none;
}

.progress-ring__circle {
  transition: stroke-dashoffset 0.1s linear;
  transform-origin: 50% 50%;
}

.mini-cover-wrapper {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  overflow: hidden;
  position: relative;
  z-index: 1;
  background-color: var(--el-fill-color);
  display: flex;
  align-items: center;
  justify-content: center;
}

.mini-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mini-cover.spinning {
  animation: spin 10s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.play-status-icon {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
  backdrop-filter: blur(2px);
}

.trigger-divider {
  width: 1px;
  height: 16px;
  background-color: var(--el-border-color);
  margin: 0 12px;
}

.trigger-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--el-text-color-primary);
}

.mobile-menu-popup {
  position: absolute;
  bottom: 60px;
  right: 0;
  width: 100%;
  background-color: color-mix(in srgb, var(--el-bg-color) 80%, transparent);
  backdrop-filter: blur(50px);
  -webkit-backdrop-filter: blur(50px);
  border: 1px solid var(--el-border-color);
  border-radius: 24px;
  padding: 6px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mobile-nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-radius: 20px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: all 0.2s;
}

.mobile-nav-item:hover {
  background-color: color-mix(in srgb, var(--el-text-color-primary) 8%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.mobile-nav-item:active {
  background-color: var(--el-fill-color);
}

.mobile-nav-item.active {
  background-color: color-mix(in srgb, var(--el-color-primary) 15%, transparent);
  color: var(--el-color-primary);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.mobile-nav-label {
  font-size: 14px;
  font-weight: 500;
}

.mobile-menu-divider {
  height: 1px;
  background-color: var(--el-border-color);
  margin: 4px 12px;
}

.mobile-menu-fade-enter-active,
.mobile-menu-fade-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.mobile-menu-fade-enter-from,
.mobile-menu-fade-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.95);
}
</style>

<style>
/* 播放页背景跟随封面主色 */
html.is-player-page,
html.is-player-page body {
  background-color: color-mix(in srgb, var(--player-canvas, var(--el-bg-color)) 30%, var(--el-bg-color));
  overscroll-behavior: none;
}

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.3s ease;
}

.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(10px);
}

.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
