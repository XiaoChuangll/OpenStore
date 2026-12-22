/**
 * 各页面卡片的默认配置。
 * 建库时的种子数据、以及后台「恢复默认」都以这份为准：
 *   page  页面标识（home = 首页「首页」页签，system = 首页「系统」页签，about = 关于页面）
 *   key   卡片标识，前端按它渲染对应的板块
 *   title 后台里显示的名称（system 页签的卡片会把它当前端卡片标题）
 */
module.exports = [
  // 首页 · 首页页签
  { page: 'home', key: 'system-status', title: '系统状态监控', sort_order: 10 },
  { page: 'home', key: 'overview', title: '市场概览', sort_order: 20 },
  {
    page: 'home',
    key: 'quick_entries',
    title: '快捷入口',
    sort_order: 25,
    style: {
      accent: 'bg-blue',
      entries: [
        { title: '应用库', description: '浏览和搜索全部鸿蒙应用', url: '/apps', icon: 'grid' },
        { title: '手表专区', description: '手表截图、版本与权限', url: '/watch-apps', icon: 'watch' },
        { title: '今日上新', description: '最新上架与版本更新', url: '/updates', icon: 'updates' },
        { title: '下载王', description: '每天新增下载冠军', url: '/rank/daily-kings', icon: 'daily' },
        { title: '邀测专区', description: '尝鲜测试与邀请码入口', url: '/invite-test', icon: 'invite' },
        { title: '精选专题', description: '按主题发现优质应用', url: '/topics', icon: 'topics' },
        { title: '排行榜单', description: '总榜、评分榜与口碑榜', url: '/rank/total', icon: 'rank' },
        { title: '关于我们', description: '项目介绍、技术栈与反馈', url: '/about', icon: 'about' },
      ],
    },
  },
  { page: 'home', key: 'topic-spotlight', title: '精选专题', sort_order: 30 },
  { page: 'home', key: 'rank-overview', title: '榜单排行', sort_order: 40 },
  { page: 'home', key: 'chart-distribution', title: '评分与 SDK 分布', sort_order: 50 },
  { page: 'home', key: 'app-list', title: '应用搜索', sort_order: 60 },

  // 首页 · 系统页签
  { page: 'system', key: 'music', title: '在线播放', sort_order: 10, style: { span: 24, accent: 'bg-red' } },
  { page: 'system', key: 'announcements', title: '公告', sort_order: 20, style: { span: 24, accent: 'bg-yellow' } },
  { page: 'system', key: 'apps', title: '应用', sort_order: 30, style: { span: 24, accent: 'bg-yellow' } },
  { page: 'system', key: 'friend_links', title: '友情链接', sort_order: 40, style: { span: 12, accent: 'bg-yellow' } },
  { page: 'system', key: 'group_chats', title: '群聊', sort_order: 50, style: { span: 12, accent: 'bg-green' } },

  // 关于页面
  { page: 'about', key: 'hero', title: '页面头部', sort_order: 5 },
  { page: 'about', key: 'content', title: '页面内容', sort_order: 10 },
  { page: 'about', key: 'social', title: '联系我们', sort_order: 15 },
  { page: 'about', key: 'author', title: '关于作者', sort_order: 20 },
  { page: 'about', key: 'tech-stack', title: '技术栈', sort_order: 30 },
  { page: 'about', key: 'contributors', title: '鸣谢', sort_order: 35 },
  { page: 'about', key: 'changelogs', title: '更新日志', sort_order: 40 },
  { page: 'about', key: 'commits', title: '最近提交', sort_order: 50 },
  { page: 'about', key: 'feedback', title: '意见反馈', sort_order: 60 },
];
