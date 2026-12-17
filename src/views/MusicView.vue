<template>
  <div
    class="music-view"
    :style="{
      paddingBottom: viewMode === 'playlist'
        ? '0px'
        : ((playerStore.showPlayer && playerStore.currentTrack) ? (isMobile ? '85px' : '100px') : '20px')
    }"
  >
    



    <!-- Main Content -->
    <div class="music-content" v-loading="loading">
      
      <!-- 音乐页头部：身份 + 主切换 + 搜索 + 线路/账号，合成一块，避免顶部堆两张卡 -->
      <section class="music-hero" v-if="viewMode === 'home' || viewMode === 'mine'">
         <div class="hero-head">
            <div class="hero-identity">
               <span class="hero-icon">
                  <img src="/music.png" class="hero-logo" alt="" aria-hidden="true" />
               </span>
               <div class="hero-text">
                  <h2 class="hero-title">{{ greeting }}{{ playerStore.userProfile ? '，' + playerStore.userProfile.nickname : '' }}</h2>
                  <p class="hero-sub">{{ HERO_SUB }}</p>
               </div>
            </div>

            <el-radio-group v-model="mainTab" size="small" class="hero-tabs" @change="handleMainTabChange">
               <el-radio-button label="home">首页</el-radio-button>
               <el-radio-button label="mine">歌单</el-radio-button>
               <el-radio-button label="podcast">播客</el-radio-button>
            </el-radio-group>
         </div>

         <div class="hero-bar">
             <!-- API Status (Left) -->
             <div class="api-status-wrapper">
                <el-dropdown v-if="currentApi" trigger="click" placement="bottom-start" @command="handleSwitchApi">
                   <button type="button" class="line-chip">
                     <span class="line-dot"></span>
                     <span class="line-name">{{ lineLabel(currentApi) }}</span>
                     <span v-if="currentApi.latency" class="line-latency">{{ currentApi.latency }}ms</span>
                     <el-icon :size="12" class="line-caret"><ArrowDown /></el-icon>
                   </button>
                   <template #dropdown>
                      <el-dropdown-menu>
                         <el-dropdown-item v-for="api in availableApis" :key="api.id" :command="api">
                            <span class="line-item">
                               <span class="line-name">{{ lineLabel(api) }}</span>
                               <span v-if="api.latency" class="line-latency">{{ api.latency }}ms</span>
                            </span>
                         </el-dropdown-item>
                         <el-dropdown-item v-if="availableApis.length === 0" disabled>无可用线路</el-dropdown-item>
                      </el-dropdown-menu>
                   </template>
                </el-dropdown>

                <span v-else-if="checkingApi" class="line-chip is-checking">
                  <el-icon class="is-loading" :size="12"><Loading /></el-icon>
                  正在寻找线路
                </span>
                <span v-else class="line-chip is-offline">
                  <span class="line-dot"></span>
                  无可用线路
                </span>
             </div>

             <!-- Search Box (Center/Bottom) -->
             <div class="search-box">
                 <el-input 
                   v-model="searchKeyword" 
                   placeholder="搜索歌曲、歌手、专辑..." 
                   class="search-input" 
                   @keyup.enter="handleSearch" 
                   clearable
                 >
                    <template #prefix>
                      <el-icon><Search /></el-icon>
                    </template>
                    <template #append>
                      <el-button @click="handleSearch" :loading="searchLoading">搜索</el-button>
                    </template>
                 </el-input>
             </div>

             <!-- User Controls (Right) -->
             <div class="header-right-actions">
                  <div class="api-actions">
                     <el-tooltip content="重新检测最佳线路" placement="bottom" v-if="!currentApi && !checkingApi">
                        <el-button circle size="small" :icon="Refresh" @click="findBestApi" />
                     </el-tooltip>
                  </div>

                  <!-- Login Entry -->
                  <div class="user-actions">
                      <template v-if="playerStore.userProfile">
                          <el-dropdown trigger="click" @command="handleUserCommand">
                              <div class="flex-center cursor-pointer" style="display: flex; align-items: center;">
                                  <el-avatar :size="30" :src="playerStore.userProfile.avatarUrl" style="margin-right: 8px;" />
                                  <span class="username" style="font-size: 14px; color: var(--el-text-color-regular); max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ playerStore.userProfile.nickname }}</span>
                              </div>
                              <template #dropdown>
                                  <el-dropdown-menu>
                                      <el-dropdown-item command="logout">退出登录</el-dropdown-item>
                                  </el-dropdown-menu>
                              </template>
                          </el-dropdown>
                      </template>
                      <el-button v-else link type="primary" size="small" @click="playerStore.showLoginDialog = true">
                         <span style="display: flex; align-items: center;">
                            <el-icon class="mr-1"><User /></el-icon> 登录
                         </span>
                      </el-button>
                  </div>
             </div>
         </div>
        <div class="search-type-selector mt-3" v-if="searchKeyword || searchResults.length > 0">
           <el-radio-group v-model="searchType" size="small" @change="handleSearch">
              <el-radio-button :value="1">单曲</el-radio-button>
              <el-radio-button :value="10">专辑</el-radio-button>
              <el-radio-button :value="100">歌手</el-radio-button>
           </el-radio-group>
        </div>
      </section>

      <!-- Search Results -->
      <div v-if="searchResults.length > 0" class="section mb-4">
        <div class="section-header">
           <div style="display: flex; align-items: center; gap: 8px;">
             <h3>搜索结果</h3>
             <el-select
               v-model="downloadQuality"
               size="small"
               style="width: 120px;"
             >
               <el-option label="标准" value="standard" />
               <el-option label="高" value="higher" />
               <el-option label="极高" value="exhigh" />
               <el-option label="无损" value="lossless" />
             </el-select>
           </div>
           <el-button link @click="clearSearch">清除</el-button>
        </div>
        
        <!-- Song List -->
        <div v-if="searchType === 1" class="song-list">
           <div v-for="song in searchResults" :key="song.id" class="song-item" @click="playSong(song)">
              <el-image :src="getCover(song)" class="song-cover" lazy>
                 <template #error><el-icon><Headset /></el-icon></template>
              </el-image>
              <div class="song-info">
                 <div class="song-name-row">
                   <div class="song-name" v-html="highlight(song.name)"></div>
                   <div v-if="isVipSong(song)" class="song-vip-badge">VIP</div>
                 </div>
                 <div class="song-artist">{{ getArtistName(song) }} - {{ song.al?.name || song.album?.name }}</div>
              </div>
              <div class="song-action">
                 <el-button circle size="small" :icon="Download" @click.stop="downloadSong(song)" />
              </div>
           </div>
        </div>

        <!-- Album Grid -->
        <div v-else-if="searchType === 10" class="album-grid">
           <div v-for="album in searchResults" :key="album.id" class="album-card" @click="openAlbum(album)">
              <el-image :src="album.picUrl" class="album-cover" lazy />
              <div class="album-name" v-html="highlight(album.name)"></div>
              <div class="album-artist">{{ album.artist?.name }}</div>
           </div>
        </div>

        <!-- Artist Grid -->
        <div v-else-if="searchType === 100" class="artist-grid">
           <div v-for="artist in searchResults" :key="artist.id" class="artist-card" @click="openArtist(artist)">
              <el-image :src="artist.picUrl" class="artist-cover" lazy />
              <div class="artist-name" v-html="highlight(artist.name)"></div>
           </div>
        </div>

        <!-- Pagination -->
        <div class="pagination-container mt-4" v-if="total > 0">
           <el-pagination
             background
             layout="prev, pager, next"
             :pager-count="isMobile ? 5 : 7"
             :small="isMobile"
             :total="total"
             :page-size="pageSize"
             v-model:current-page="currentPage"
             @current-change="handlePageChange"
             hide-on-single-page
           />
        </div>

      </div>

      <!-- Discovery Sections (Only show when no search) -->
      <template v-if="searchResults.length === 0 && viewMode !== 'playlist'">

      <Transition :name="transitionName" mode="out-in">
        <div v-if="viewMode === 'home'" key="home">
            <!-- Personalized Recommendations V2 (Home Only) -->
            <div class="section mb-4">
                <div class="personalized-grid-v2">
                    <!-- Left Column -->
                    <div class="left-col">
                    <!-- Daily Recommend -->
                    <div class="personalized-card-v2 daily-card-v2" @click="handleDailyRecommend">
                        <div class="card-icon-wrapper">
                            <el-icon :size="40" class="daily-icon"><Calendar /></el-icon>
                            <span class="daily-date">{{ currentDay }}</span>
                        </div>
                        <div class="card-text-v2">
                            <div class="card-title-v2">每日推荐</div>
                            <div class="card-desc-v2">根据你的音乐口味 · 每日更新</div>
                        </div>
                        <span class="card-arrow" aria-hidden="true">
                            <el-icon :size="16"><ArrowRight /></el-icon>
                        </span>
                    </div>
                    
                    <!-- Liked Music -->
                    <div class="personalized-card-v2 like-card-v2" @click="handleLikedMusic">
                        <div class="card-icon-wrapper like-icon-wrapper">
                            <el-image v-if="likedPlaylistCover" :src="likedPlaylistCover" class="like-cover" fit="cover" />
                            <template v-else>
                                <el-icon :size="25" class="like-icon"><Star /></el-icon>
                            </template>
                        </div>
                        <div class="card-text-v2">
                            <div class="card-title-v2">喜欢的音乐</div>
                            <div class="card-desc-v2">发现你独特的音乐品味</div>
                        </div>
                        <span class="card-arrow" aria-hidden="true">
                            <el-icon :size="16"><ArrowRight /></el-icon>
                        </span>
                    </div>
                    </div>

                    <!-- Right Column: Private FM -->
                <div
                    class="right-col fm-card-v2"
                    :class="{ 'is-playing': playerStore.playMode === 'fm' && playerStore.isPlaying }"
                    @click="handleFmPlay"
                >
                    <div class="fm-bg-blur" :style="{ backgroundImage: `url(${(fmTrack && getCover(fmTrack)) || 'https://p2.music.126.net/6y-UleORITEDbvrOLV0Q8A==/5639395138885805.jpg'})` }"></div>
                    <div class="fm-content">
                    <div class="fm-cover-wrapper">
                        <el-image :src="(fmTrack && getCover(fmTrack)) || 'https://p2.music.126.net/6y-UleORITEDbvrOLV0Q8A==/5639395138885805.jpg'" class="fm-cover" fit="cover">
                        <template #placeholder><div class="fm-cover-placeholder"></div></template>
                        <template #error>
                            <div class="fm-cover-placeholder fm-cover-error">
                                <el-icon :size="34"><Headset /></el-icon>
                            </div>
                        </template>
                        </el-image>
                        <div class="fm-tag"><span class="fm-live-dot"></span>私人 FM</div>
                    </div>
                    <div class="fm-info-controls">
                            <div class="fm-info">
                                <div class="fm-title">{{ fmTrack?.name || '私人FM' }}</div>
                                <div class="fm-artist">
                                <el-icon><Headset /></el-icon> <span class="text-ellipsis">{{ fmTrack ? getArtistName(fmTrack) : '听见喜欢的音乐' }}</span>
                                </div>
                                <div class="fm-album" v-if="fmTrack">
                                <el-icon><Collection /></el-icon> <span class="text-ellipsis">{{ fmTrack?.al?.name || fmTrack?.album?.name || '未知专辑' }}</span>
                                </div>
                            </div>
                            
                            <div class="fm-controls">
                                <el-button circle size="large" class="fm-btn-play" @click.stop="handleFmPlay">
                                <MediaIcon :name="playerStore.playMode === 'fm' && playerStore.isPlaying ? 'pause' : 'play'" class="fm-play-icon" />
                                </el-button>
                                <el-button circle class="fm-btn-sub fm-btn-next" @click.stop="handleFmNext">
                                <el-icon :size="20"><CaretRight /></el-icon>
                                </el-button>
                                <el-button circle class="fm-btn-sub fm-btn-trash" @click.stop="handleFmTrash">
                                <el-icon :size="18"><Delete /></el-icon>
                                </el-button>
                            </div>
                        </div>
                    </div>
                    </div>
                </div>
            </div>
                
            <!-- Radar Playlist (Home Preview) -->
            <div class="section mb-4">
                <div class="section-header">
                    <h3 @click="openMore('radar')" class="cursor-pointer">雷达歌单</h3>
                    <el-button link @click="openMore('radar')">更多 <el-icon><ArrowRight /></el-icon></el-button>
                </div>
                <el-skeleton :loading="radarLoading || radarPlaylists.length === 0" animated :count="1">
                    <template #template>
                    <div class="playlist-grid mobile-scroll">
                        <div v-for="i in 7" :key="i" class="playlist-card">
                        <div class="cover-wrapper">
                            <el-skeleton-item variant="image" style="width: 100%; height: 100%;" />
                        </div>
                        <el-skeleton-item variant="text" style="width: 80%" />
                        </div>
                    </div>
                    </template>
                    <template #default>
                    <div class="playlist-grid mobile-scroll">
                        <div v-for="list in radarPlaylists.slice(0, 7)" :key="list.id" class="playlist-card" @click="openPlaylist(list)">
                            <div class="cover-wrapper">
                                <el-image :src="list.coverImgUrl || list.picUrl" class="playlist-cover" lazy />
                                <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(list.playCount) }}</div>
                            </div>
                            <div class="playlist-name">{{ list.name }}</div>
                        </div>
                        </div>
                    </template>
                </el-skeleton>
            </div>

            <!-- Recommended Playlist (Home Preview) -->
            <div class="section mb-4">
                <div class="section-header">
                    <h3 @click="openMore('recommend')" class="cursor-pointer">推荐歌单</h3>
                    <el-button link @click="openMore('recommend')">更多 <el-icon><ArrowRight /></el-icon></el-button>
                </div>
                <el-skeleton :loading="recommendLoading || recommendPlaylists.length === 0" animated>
                    <template #template>
                    <div class="playlist-grid mobile-scroll">
                        <div v-for="i in 7" :key="i" class="playlist-card">
                        <div class="cover-wrapper">
                            <el-skeleton-item variant="image" style="width: 100%; height: 100%;" />
                        </div>
                        <el-skeleton-item variant="text" style="width: 80%" />
                        </div>
                    </div>
                    </template>
                    <template #default>
                    <div class="playlist-grid mobile-scroll">
                        <div v-for="list in recommendPlaylists.slice(0, 7)" :key="list.id" class="playlist-card" @click="openPlaylist(list)">
                            <div class="cover-wrapper">
                                <el-image :src="list.picUrl || list.coverImgUrl" class="playlist-cover" lazy />
                                <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(list.playCount) }}</div>
                            </div>
                            <div class="playlist-name">{{ list.name }}</div>
                        </div>
                        </div>
                    </template>
                </el-skeleton>
            </div>

            <!-- Rankings (Home Preview) -->
            <div class="section mb-4">
                <div class="section-header">
                    <h3 @click="openMore('rank')" class="cursor-pointer">排行榜</h3>
                    <el-button link @click="openMore('rank')">更多 <el-icon><ArrowRight /></el-icon></el-button>
                </div>
                
                <!-- Home View: List Layout -->
                <el-skeleton :loading="topList.length === 0" animated>
                    <template #template>
                    <div class="rank-grid">
                        <div v-for="i in 4" :key="i" class="rank-card">
                        <div class="rank-cover-wrapper">
                            <el-skeleton-item variant="image" style="width: 100%; height: 100%; border-radius: 8px;" />
                        </div>
                        <div class="rank-songs">
                            <div class="rank-song-row" style="white-space: normal; text-overflow: clip;">
                            <el-skeleton-item variant="text" style="width: 80%" />
                            </div>
                            <div class="rank-song-row" style="white-space: normal; text-overflow: clip;">
                            <el-skeleton-item variant="text" style="width: 80%" />
                            </div>
                            <div class="rank-song-row" style="white-space: normal; text-overflow: clip;">
                            <el-skeleton-item variant="text" style="width: 80%" />
                            </div>
                        </div>
                        <div class="playlist-name" v-if="isMobile">
                            <el-skeleton-item variant="text" style="width: 60%" />
                        </div>
                        </div>
                    </div>
                    </template>
                    <template #default>
                    <div class="rank-grid">
                        <div v-for="rank in topList.slice(0, 4)" :key="rank.id" class="rank-card" @click="openPlaylist(rank)">
                        <div class="rank-cover-wrapper">
                            <el-image :src="rank.coverImgUrl" class="rank-cover" lazy />
                        </div>
                        <div class="rank-songs">
                            <div v-for="(song, idx) in rank.tracks.slice(0, 3)" :key="idx" class="rank-song-row">
                            <span class="rank-num">{{ Number(idx) + 1 }}</span>
                            <span class="rank-song-name">{{ song.first }}</span>
                            <span class="rank-song-artist">- {{ song.second }}</span>
                            </div>
                        </div>
                        <div class="playlist-name" v-if="isMobile">{{ rank.name }}</div>
                        </div>
                    </div>
                    </template>
                </el-skeleton>
            </div>
        </div>

        <div v-else-if="viewMode === 'mine'" key="mine">
            <!-- User Playlists (Mine) -->
            <div class="section mb-4">
                <Transition :name="subTransitionName" mode="out-in">
                <!-- Playlist View -->
                <div v-if="mineSubMode === 'playlist'" key="playlist">
                <el-skeleton :loading="userPlaylistLoading" animated>
                    <template #template>
                        <div class="playlist-grid">
                            <el-skeleton-item variant="image" style="width: 100%; height: 120px; border-radius: 8px;" v-for="i in 6" :key="i" />
                        </div>
                    </template>
                    <template #default>
                        <div class="playlist-grid">
                            <div v-for="list in userPlaylists" :key="list.id" class="playlist-card" @click="openPlaylist(list)">
                                <div class="cover-wrapper">
                                    <el-image :src="list.coverImgUrl || list.picUrl" class="playlist-cover" lazy />
                                    <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(list.playCount) }}</div>
                                    <div v-if="playerStore.userProfile?.userId === list.userId" class="delete-btn-wrapper" @click.stop="handleDeletePlaylist(list)">
                                        <el-icon><Delete /></el-icon>
                                    </div>
                                </div>
                                <div class="playlist-name">{{ list.name }}</div>
                            </div>
                        </div>
                        <div v-if="!userPlaylistLoading && userPlaylists.length === 0" class="text-center text-gray-500 py-10">
                            暂无歌单
                        </div>
                    </template>
                </el-skeleton>
                
                <div class="pagination-container mt-4" v-if="userPlaylistTotal > 0">
                <el-pagination
                    background
                    layout="prev, pager, next"
                    :pager-count="isMobile ? 5 : 7"
                    :small="isMobile"
                    :total="userPlaylistTotal"
                    :page-size="10"
                    v-model:current-page="userPlaylistPage"
                    @current-change="handleUserPageChange"
                    hide-on-single-page
                />
                </div>
                </div>

                <!-- Podcast View -->
                <div v-else-if="mineSubMode === 'podcast'" key="podcast">
                <el-skeleton :loading="userPodcastLoading" animated>
                    <template #template>
                        <div class="playlist-grid">
                            <el-skeleton-item variant="image" style="width: 100%; height: 120px; border-radius: 8px;" v-for="i in 6" :key="i" />
                        </div>
                    </template>
                    <template #default>
                        <div class="playlist-grid">
                            <div v-for="item in userPodcasts" :key="item.id" class="playlist-card" @click="openPodcast(item)">
                                <div class="cover-wrapper">
                                    <el-image :src="item.picUrl" class="playlist-cover" lazy />
                                    <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(item.subCount || 0) }}</div>
                                </div>
                                <div class="playlist-name">{{ item.name }}</div>
                            </div>
                        </div>
                        <div v-if="!userPodcastLoading && userPodcasts.length === 0" class="text-center text-gray-500 py-10">
                            暂无收藏的播客
                        </div>
                    </template>
                </el-skeleton>
                
                <div class="pagination-container mt-4" v-if="userPodcastTotal > 0">
                    <el-pagination
                    background
                    layout="prev, pager, next"
                    :pager-count="isMobile ? 5 : 7"
                    :small="isMobile"
                    :total="userPodcastTotal"
                    :page-size="10"
                    v-model:current-page="userPodcastPage"
                    @current-change="handleUserPodcastPageChange"
                    hide-on-single-page
                    />
                </div>
                </div>
                </Transition>
            </div>
        </div>

        <div v-else-if="viewMode === 'radar'" key="radar">
            <div class="section mb-4">
                <div class="section-header">
                    <h3>雷达歌单</h3>
                </div>
                <el-skeleton :loading="radarLoading || radarPlaylists.length === 0" animated :count="1">
                    <template #template>
                    <div class="playlist-grid">
                        <div v-for="i in 12" :key="i" class="playlist-card">
                        <div class="cover-wrapper">
                            <el-skeleton-item variant="image" style="width: 100%; height: 100%;" />
                        </div>
                        <el-skeleton-item variant="text" style="width: 80%" />
                        </div>
                    </div>
                    </template>
                    <template #default>
                    <div class="playlist-grid">
                        <div v-for="list in radarPlaylists" :key="list.id" class="playlist-card" @click="openPlaylist(list)">
                            <div class="cover-wrapper">
                                <el-image :src="list.coverImgUrl || list.picUrl" class="playlist-cover" lazy />
                                <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(list.playCount) }}</div>
                            </div>
                            <div class="playlist-name">{{ list.name }}</div>
                        </div>
                        </div>
                    </template>
                </el-skeleton>
            </div>
        </div>

        <div v-else-if="viewMode === 'recommend'" key="recommend">
             <div class="section mb-4">
                <div class="section-header">
                    <h3>推荐歌单</h3>
                </div>
                <el-skeleton :loading="recommendLoading || recommendPlaylists.length === 0" animated>
                    <template #template>
                    <div class="playlist-grid">
                        <div v-for="i in 12" :key="i" class="playlist-card">
                        <div class="cover-wrapper">
                            <el-skeleton-item variant="image" style="width: 100%; height: 100%;" />
                        </div>
                        <el-skeleton-item variant="text" style="width: 80%" />
                        </div>
                    </div>
                    </template>
                    <template #default>
                    <div class="playlist-grid">
                        <div v-for="list in recommendPlaylists" :key="list.id" class="playlist-card" @click="openPlaylist(list)">
                            <div class="cover-wrapper">
                                <el-image :src="list.picUrl || list.coverImgUrl" class="playlist-cover" lazy />
                                <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(list.playCount) }}</div>
                            </div>
                            <div class="playlist-name">{{ list.name }}</div>
                        </div>
                        </div>
                    </template>
                </el-skeleton>
            </div>
        </div>

        <div v-else-if="viewMode === 'rank'" key="rank">
            <div class="section mb-4">
                <div class="section-header">
                    <h3>排行榜</h3>
                </div>
                <el-skeleton :loading="topList.length === 0" animated>
                    <template #template>
                    <div class="playlist-grid">
                        <div v-for="i in 8" :key="i" class="playlist-card">
                        <div class="cover-wrapper">
                            <el-skeleton-item variant="image" style="width: 100%; height: 100%;" />
                        </div>
                        <el-skeleton-item variant="text" style="width: 80%" />
                        </div>
                    </div>
                    </template>
                    <template #default>
                    <div class="playlist-grid">
                        <div v-for="rank in topList" :key="rank.id" class="playlist-card" @click="openPlaylist(rank)">
                        <div class="cover-wrapper">
                            <el-image :src="rank.coverImgUrl" class="playlist-cover" lazy />
                            <div class="play-count"><el-icon><Headset /></el-icon> {{ formatCount(rank.playCount) }}</div>
                        </div>
                        <div class="playlist-name">{{ rank.name }}</div>
                        </div>
                    </div>
                    </template>
                </el-skeleton>
            </div>
        </div>
      </Transition>

      </template>

    </div>

    <!-- Login Dialog -->
    <el-dialog v-model="playerStore.showLoginDialog" title="网易云扫码登录" width="300px" center append-to-body>
       <div class="login-container">
          <div v-if="qrImg" class="qr-code">
             <div class="qr-wrapper">
                 <img :src="qrImg" alt="QR Code" :class="{ 'expired': loginStatus === '二维码已过期' }" />
                 <div class="qr-overlay" v-if="loginStatus === '二维码已过期'" @click="refreshLogin">
                     <el-icon :size="30"><Refresh /></el-icon>
                     <span>点击刷新</span>
                 </div>
             </div>
             <div class="qr-status">{{ loginStatus }}</div>
             <div class="mt-2" v-if="loginStatus !== '二维码已过期'">
                <el-button link type="primary" size="small" @click="refreshLogin">
                   <el-icon class="mr-1"><Refresh /></el-icon> 刷新二维码
                </el-button>
             </div>
          </div>
          <div v-else class="loading-qr">
             <el-icon class="is-loading" size="30"><Loading /></el-icon>
             <p>正在获取二维码...</p>
          </div>
       </div>
    </el-dialog>

    <!-- 播单详情 -->
    <div
      v-if="viewMode === 'playlist'"
      class="pl-view"
      :class="{ 'has-player-bar': playerStore.showPlayer && playerStore.currentTrack }"
    >
      <div class="pl-page">
        <!-- 歌单信息 + 操作 -->
        <header class="pl-hero">
          <el-image
            class="pl-cover"
            :src="playlistCoverSrc"
            fit="cover"
            :preview-src-list="[playlistCoverSrc]"
            preview-teleported
          >
            <template #error>
              <div class="pl-cover-fallback">
                <el-icon :size="32"><Headset /></el-icon>
              </div>
            </template>
          </el-image>

          <div class="pl-info">
            <h2 class="pl-name" :title="currentPlaylist?.name">{{ currentPlaylist?.name || '歌单' }}</h2>
            <p class="pl-meta">{{ totalPlaylistTracks }} 首</p>
          </div>

          <div class="pl-actions">
            <!-- 刷新：接口对相同地址会缓存两分钟，加时间戳重拉一次，刚改过的歌单立刻能看到 -->
            <el-button
              circle
              text
              :icon="Refresh"
              :loading="playlistRefreshing"
              title="刷新播单"
              @click.stop="refreshCurrentPlaylist"
            />

            <template v-if="!isSelectionMode">
              <el-select v-model="downloadQuality" class="pl-quality">
                <el-option label="标准" value="standard" />
                <el-option label="高" value="higher" />
                <el-option label="极高" value="exhigh" />
                <el-option label="无损" value="lossless" />
              </el-select>

              <el-button round @click.stop="toggleSelectionMode">选择下载</el-button>
            </template>

            <template v-else>
              <el-checkbox
                :model-value="isPageAllSelected"
                :indeterminate="isPageIndeterminate"
                @change="handlePageSelectAll"
              >
                本页全选
              </el-checkbox>
              <el-button round @click.stop="toggleSelectionMode">取消</el-button>
              <el-button
                type="primary"
                round
                :disabled="selectedTracks.length === 0"
                @click.stop="executeBatchDownload"
              >
                下载 ({{ selectedTracks.length }}<el-icon v-if="batchDownloadLoading" class="is-loading" style="margin-left: 4px;"><Loading /></el-icon>)
              </el-button>
            </template>

            <!-- 翻页跟着操作按钮排在信息条里 -->
            <div v-if="totalPages > 1" class="pl-pager">
              <el-button
                circle
                text
                :icon="ArrowLeft"
                :disabled="playlistPage === 1"
                @click.stop="playlistPage--"
              />
              <span class="pl-page-num">{{ playlistPage }} / {{ totalPages }}</span>
              <el-button
                circle
                text
                :icon="ArrowRight"
                :disabled="playlistPage >= totalPages"
                @click.stop="playlistPage++"
              />
            </div>
          </div>
        </header>

        <!-- 歌曲列表 -->
        <div class="pl-list">
          <div
            v-if="showPlaylistSkeleton"
            class="pl-skeleton"
            aria-busy="true"
            aria-label="正在加载歌曲"
          >
            <el-skeleton animated>
              <template #template>
                <div v-for="i in 8" :key="i" class="pl-skeleton-row">
                  <el-skeleton-item variant="text" class="pl-skeleton-index" />
                  <el-skeleton-item
                    v-if="!['album', 'artist'].includes(currentPlaylist?.type)"
                    variant="image"
                    class="pl-skeleton-cover"
                  />
                  <div class="pl-skeleton-copy">
                    <el-skeleton-item variant="text" class="pl-skeleton-name" />
                    <el-skeleton-item variant="text" class="pl-skeleton-artist" />
                  </div>
                  <el-skeleton-item variant="text" class="pl-skeleton-duration" />
                </div>
              </template>
            </el-skeleton>
          </div>

          <el-table
            v-else
            ref="playlistTableRef"
            :data="pagedPlaylistTracks"
            :show-header="false"
            style="width: 100%;"
            v-loading="playlistLoading"
            @row-click="playSong"
            :row-style="{ height: '60px' }"
            row-key="id"
          >
            <template #empty>
              <div class="pl-empty">
                <span>暂无歌曲</span>
                <el-button
                  v-if="currentPlaylist"
                  link
                  type="primary"
                  :loading="playlistRefreshing || playlistLoading"
                  @click.stop="refreshCurrentPlaylist"
                >
                  重新加载
                </el-button>
              </div>
            </template>
            <el-table-column v-if="isSelectionMode" width="55">
              <template #default="{ row }">
                 <el-checkbox
                   :model-value="isSelected(row)"
                   @click.stop
                   @change="(val: boolean) => toggleRowSelection(row, val)"
                 />
              </template>
            </el-table-column>
            <el-table-column
              type="index"
              class-name="pl-index-cell"
              :width="isMobile ? 44 : 56"
              :index="(i: number) => (playlistPage - 1) * 10 + i + 1"
            />
            <el-table-column min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <div class="song-row-content">
                <el-image 
                  v-if="!['album', 'artist'].includes(currentPlaylist?.type)"
                  :src="row.al?.picUrl || row.album?.picUrl || row.coverImgUrl" 
                  class="song-row-cover" 
                  lazy
                >
                  <template #error><div class="song-row-cover-placeholder"></div></template>
                </el-image>
                <div class="song-row-info">
                  <div class="song-row-name-row">
                    <div class="song-row-name">{{ row.name }}</div>
                    <div v-if="isVipSong(row)" class="song-vip-badge">VIP</div>
                  </div>
                  <div class="song-row-artist">{{ getArtistName(row) }}</div>
                </div>
                <div class="song-row-duration">{{ formatDuration(row.dt || row.duration) }}</div>
              </div>
            </template>
            </el-table-column>
          </el-table>
        </div>

      </div>
    </div>

  </div>
</template>

<script setup lang="ts">
import {
    ref,
    onMounted,
    onUnmounted,
    onActivated,
    onDeactivated,
    nextTick,
    watch,
    computed,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useTitle } from '@vueuse/core';
import { usePlayerStore } from '../stores/player';
import { useLayoutStore } from '../stores/layout';
import { proxyRequest, getMusicApis } from '../services/api';
import { musicCache } from '../utils/cache'; // Import CacheManager
import { downloadDirect, proxyUrl } from '../utils/music-source';
import { ElMessage, ElMessageBox } from 'element-plus';
import { setPageShareMeta } from '../utils/page-share';
import MediaIcon from '../components/MediaIcon.vue';
import { Search, Loading, Headset, Download, ArrowLeft, ArrowRight, Refresh, ArrowDown, Calendar, Star, CaretRight, Delete, Collection, User } from '@element-plus/icons-vue';

defineOptions({
  name: 'MusicView'
});

const router = useRouter();
const route = useRoute();
const playerStore = usePlayerStore();
const layoutStore = useLayoutStore();
const pageHeaderRef = ref<HTMLElement | null>(null);

// Title & Description Management
const documentTitleRef = useTitle();
watch(() => playerStore.currentTrack, (track) => {
  if (track) {
    documentTitleRef.value = track.name;
    
    const artist = track.ar?.map((a: any) => a.name).join('/') || track.artists?.map((a: any) => a.name).join('/') || '未知歌手';
    const album = track.al?.name || track.album?.name || '';
    
    const desc = `歌手：${artist}${album ? ` | 专辑：${album}` : ''}`;
    
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', desc);
  } else {
    documentTitleRef.value = 'OpenStore | 音乐';
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', '畅听海量音乐，发现你的专属歌单。');
  }
}, { immediate: true });

// Greeting Logic
const greeting = computed(() => {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 11) return '上午好';
  if (hour < 13) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
});

const currentDay = ref(new Date().getDate());



// FM Logic
const fmTrack = computed(() => {
  // If we have a last played FM track, always show it
  // unless we are currently playing FM, then show current track
  if (playerStore.playMode === 'fm' && playerStore.currentTrack) {
    // Check if currentTrack is actually an FM track (to prevent flashing regular songs)
    const isFmSong = playerStore.personalFm.some((t: any) => t.id === playerStore.currentTrack?.id);
    if (isFmSong) return playerStore.currentTrack;
  }
  return playerStore.lastFmTrack;
});

const handleFmPlay = async (e?: Event) => {
  e?.stopPropagation();
  // If currently in FM mode, toggle play
  if (playerStore.playMode === 'fm') {
    playerStore.togglePlay();
  } else {
    // If not in FM mode, switch to FM mode
    // If we have a last FM track, try to resume it or just play FM
    await playerStore.playFm();
  }
};

const handleFmNext = async (e: Event) => {
  e.stopPropagation();
  await playerStore.next();
};

const handleFmTrash = async (e: Event) => {
  e.stopPropagation();
  await playerStore.fmTrash();
};

// Mobile Check
const isMobile = ref(false);
const checkMobile = () => {
  isMobile.value = window.innerWidth <= 768;
};

// API State
const currentApi = ref<any>(null);
const checkingApi = ref(true);
const loading = ref(false);
const availableApis = ref<any[]>([]);
/** 线路编号：对外只说「路线 N」，不暴露上游真实地址 */
const lineNumbers = ref<Record<string, number>>({});

const lineKey = (api: any) => String(api?.id ?? api?.url ?? '');

const lineLabel = (api: any) => {
  const n = lineNumbers.value[lineKey(api)];
  return n ? `路线 ${n}` : '线路';
};

const qrImg = ref('');
const loginStatus = ref('');
let loginTimer: any = null;
let unikey = '';

// Content State
const searchKeyword = ref('');
const searchType = ref(1); // 1: Song, 10: Album, 100: Artist
const searchLoading = ref(false);
const searchResults = ref<any[]>([]);
const currentPage = ref(1);
const pageSize = ref(10);
const total = ref(0);
const radarPlaylists = ref<any[]>([]);
const radarLoading = ref(false);
const recommendPlaylists = ref<any[]>([]);
const recommendLoading = ref(false);
const topList = ref<any[]>([]);
const userPlaylists = ref<any[]>([]);
const userPlaylistLoading = ref(false);
const userPlaylistPage = ref(1);
const userPlaylistTotal = ref(0);

// Podcast State
const userPodcasts = ref<any[]>([]);
const userPodcastLoading = ref(false);
const userPodcastPage = ref(1);
const userPodcastTotal = ref(0);

// 播单视图状态
const playlistReturnMode = ref<'home' | 'radar' | 'recommend' | 'rank' | 'mine'>('home');
const currentPlaylist = ref<any>(null);
const playlistTracks = ref<any[]>([]);
const totalPlaylistTracks = ref(0);
const playlistLoading = ref(false);
const playlistPage = ref(1);
const PLAYLIST_FALLBACK_COVER = '/music.png';

const playlistCoverSrc = computed(
    () => currentPlaylist.value?.coverImgUrl || currentPlaylist.value?.picUrl || PLAYLIST_FALLBACK_COVER
);

const pagedPlaylistTracks = computed(() => {
    const start = (playlistPage.value - 1) * 10;
    return playlistTracks.value
        .slice(start, start + 10)
        .filter((item: any) => item && item.id !== undefined && item.id !== null);
});

const showPlaylistSkeleton = computed(
    () => playlistLoading.value && pagedPlaylistTracks.value.length === 0
);

// View Mode
const viewMode = ref<'home' | 'radar' | 'recommend' | 'rank' | 'mine' | 'playlist'>('home');
const mineSubMode = ref<'playlist' | 'podcast'>('playlist');

const transitionName = ref('slide-left');
const subTransitionName = ref('slide-left');

watch(viewMode, (newVal, oldVal) => {
  const order = ['home', 'mine'];
  const newIndex = order.indexOf(newVal);
  const oldIndex = order.indexOf(oldVal);
  
  if (newIndex !== -1 && oldIndex !== -1) {
    transitionName.value = newIndex > oldIndex ? 'slide-left' : 'slide-right';
  } else {
    // Default transition for other views
    transitionName.value = 'fade';
  }
});

watch(mineSubMode, (newVal, oldVal) => {
  const order = ['playlist', 'podcast'];
  const newIndex = order.indexOf(newVal);
  const oldIndex = order.indexOf(oldVal);
  subTransitionName.value = newIndex > oldIndex ? 'slide-left' : 'slide-right';
});

const mainTab = computed({
  get: () => {
    if (viewMode.value === 'mine') {
        return mineSubMode.value === 'podcast' ? 'podcast' : 'mine';
    }
    return 'home';
  },
  set: (val) => {
    if (val === 'mine') {
       mineSubMode.value = 'playlist';
       openMore('mine');
    } else if (val === 'podcast') {
       mineSubMode.value = 'podcast';
       openMore('mine');
    } else {
       viewMode.value = 'home';
       layoutStore.setPageInfo('在线播放', true, goBack);
    }
  }
});

const handleMainTabChange = () => {
   // Logic handled by computed setter
};


const goBack = () => {
    if (viewMode.value !== 'home') {
        viewMode.value = 'home';
        layoutStore.setPageInfo('在线播放', true, goBack);
        playerStore.viewModeRequest = ''; // Reset request
        return;
    }
    router.push('/');
};

/** 打开播单视图 */
const enterPlaylistView = () => {
    if (viewMode.value !== 'playlist') {
        playlistReturnMode.value = viewMode.value as 'home' | 'radar' | 'recommend' | 'rank' | 'mine';
    }
    playlistTracks.value = [];
    totalPlaylistTracks.value = 0;
    playlistPage.value = 1;
    viewMode.value = 'playlist';
    layoutStore.setPageInfo('播单', true, closePlaylistDialog);
    document.title = 'OpenStore | 播单';
    void nextTick(() => window.scrollTo({ top: 0, left: 0, behavior: 'auto' }));
};

const closePlaylistDialog = () => {
    if (viewMode.value === 'playlist') {
        viewMode.value = playlistReturnMode.value || 'home';
    }
    if (route.path === '/music') restorePageTitle();
};

const restorePageTitle = () => {
    let title = '在线播放';
    if (viewMode.value === 'radar') title = '雷达歌单';
    else if (viewMode.value === 'recommend') title = '推荐歌单';
    else if (viewMode.value === 'rank') title = '排行榜';
    else if (viewMode.value === 'mine') title = '我的歌单';
    
    layoutStore.setPageInfo(title, true, goBack);
    document.title = `OpenStore | ${title}`;
};

watch(
    () => route.path,
    (path) => {
        if (path !== '/music' && viewMode.value === 'playlist') {
            viewMode.value = playlistReturnMode.value || 'home';
        }
    }
);

onDeactivated(() => {
    if (viewMode.value === 'playlist') {
        viewMode.value = playlistReturnMode.value || 'home';
    }
});

/*
 * 音乐页的分享卡片（浏览器标题 + og 图）跟着页面上那张图走：
 * - 正在放歌        → 歌名 / 歌手 / 网易云封面
 * - 首页（没在放歌）→ 私人 FM 卡片那张网易云图 + 图旁边那行字
 * - 更多歌单        → 第一张歌单的封面 + 歌单名
 * 只在音乐页生效，否则会被 keep-alive 保活的这个组件串到别的页面去。
 */

/* 首页那三个「更多」列表：分享时用第一张歌单的封面 */
const SECTION_TITLES: Record<string, string> = {
    radar: '雷达歌单',
    recommend: '推荐歌单',
    rank: '排行榜',
};

/** 音乐页顶部的图标（hero 上那张）和它下面那行字：首页分享就用这两个 */
const HERO_LOGO = '/music.png';
const HERO_SUB = '每日推荐 · 歌单 · 排行榜，由此开启好心情 ~';

const sectionMode = computed(() => (SECTION_TITLES[viewMode.value] ? viewMode.value : ''));

const firstSectionPlaylist = computed(() => {
    if (viewMode.value === 'radar') return radarPlaylists.value[0] || null;
    if (viewMode.value === 'recommend') return recommendPlaylists.value[0] || null;
    if (viewMode.value === 'rank') return topList.value[0] || null;
    return null;
});

const playlistCover = (list: any) => list?.coverImgUrl || list?.picUrl || list?.cover || '';

const syncSongShareMeta = async () => {
    if (window.location.pathname !== '/music') return;

    /*
     * 更多歌单：卡片用第一张歌单的封面和它的名字。
     * 地址上写下 ?view=，分享出去的链接服务端才知道该渲染哪个列表的封面。
     */
    if (sectionMode.value) {
        const mode = sectionMode.value;
        if (String(route.query.view || '') !== mode) {
            await router.replace({ path: '/music', query: { ...route.query, view: mode } });
        }
        const first = firstSectionPlaylist.value;
        const title = `OpenStore | ${SECTION_TITLES[mode]}`;
        setPageShareMeta({
            title,
            description: first?.name || '畅听海量音乐，发现你的专属歌单。',
            image: playlistCover(first) || HERO_LOGO,
        });
        await nextTick();
        document.title = title;
        return;
    }

    const track = playerStore.currentTrack;
    if (track) {
        // 地址上带住歌曲 id，分享出去的链接才能让服务端渲染出歌曲卡片
        if (String(route.query.track || '') !== String(track.id)) {
            await router.replace({ path: '/music', query: { ...route.query, track: String(track.id) } });
        }

        setPageShareMeta({
            title: track.name,
            description: getArtistName(track),
            image: getCover(track),
        });
        /*
         * 标签页标题保持纯歌名（这个页面原来的行为）。
         * 注册分享信息会触发 App 里的 applyPageMeta 写成「站点名 | 歌名」，所以等它跑完再覆盖。
         */
        await nextTick();
        document.title = track.name;
        return;
    }

    /*
     * 首页没在放歌：分享图和副标题就用页面上那张音乐图标 + 它下面那行字。
     * 顺手把地址上残留的歌曲 id 去掉，免得分享出去的链接还是上一首歌的卡片。
     */
    if (route.query.track) {
        const query = { ...route.query };
        delete query.track;
        await router.replace({ path: '/music', query });
    }

    const title = 'OpenStore | 音乐';
    setPageShareMeta({
        title,
        description: HERO_SUB,
        image: HERO_LOGO,
    });
    await nextTick();
    document.title = title;
};

watch(() => playerStore.currentTrack?.id, syncSongShareMeta, { immediate: true });
// 栏目切换 / 第一张歌单加载出来 / FM 换歌时，卡片跟着刷新
watch(
    [
        viewMode,
        () => radarPlaylists.value[0]?.id,
        () => recommendPlaylists.value[0]?.id,
        () => topList.value[0]?.id,
    ],
    syncSongShareMeta
);
// 从播放页返回音乐页时，把分享卡片再刷回当前歌曲
onActivated(syncSongShareMeta);

/*
 * 音乐页刷新后不再把上一首还原回来：这里不是播放页，
 * 还原了只会平白挂一条暂停的迷你播放器在页面上。
 * 歌曲只在「正在播放」页刷新时才接着放（见 PlayerView 的 restore*）。
 */

const openMore = async (mode: 'radar' | 'recommend' | 'rank' | 'mine') => {
    if (!currentApi.value) return;
    
    // Clear search results when switching views
    clearSearch();

    viewMode.value = mode;
    const baseUrl = currentApi.value.baseUrl;
    
    let title = '';
    if (mode === 'radar') title = '雷达歌单';
    else if (mode === 'recommend') title = '推荐歌单';
    else if (mode === 'rank') title = '排行榜';
    else if (mode === 'mine') title = '我的歌单';
    
    layoutStore.setPageInfo(title, true, goBack);
    
    if (mode === 'radar') {
        if (radarPlaylists.value.length <= 7) {
             radarLoading.value = true;
             try {
                 const res = await proxyRequest(`${baseUrl}/personalized?limit=50`, 'GET', {}, null);
                 if (res.data?.result) radarPlaylists.value = res.data.result;
             } finally {
                 radarLoading.value = false;
             }
        }
    } else if (mode === 'recommend') {
        if (recommendPlaylists.value.length <= 7) {
             recommendLoading.value = true;
             try {
                 const res = await proxyRequest(`${baseUrl}/top/playlist/highquality?limit=50`, 'GET', {}, null);
                 if (res.data?.playlists) recommendPlaylists.value = res.data.playlists;
             } finally {
                 recommendLoading.value = false;
             }
        }
    } else if (mode === 'mine') {
        if (mineSubMode.value === 'playlist') {
            if (userPlaylists.value.length === 0) fetchUserPlaylists();
        } else if (mineSubMode.value === 'podcast') {
            if (userPodcasts.value.length === 0) fetchUserPodcasts();
        }
    }
};

const fetchUserPodcasts = async () => {
    if (!currentApi.value) return;
    
    userPodcastLoading.value = true;
    try {
        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        
        const limit = 10;
        const offset = (userPodcastPage.value - 1) * limit;

        const res = await proxyRequest(`${baseUrl}/dj/sublist?limit=${limit}&offset=${offset}&cookie=${cookieEncoded}`, 'GET', headers, {});
        

        if (res.data?.djRadios) {
            userPodcasts.value = res.data.djRadios;
            userPodcastTotal.value = res.data.count || res.data.djRadios.length; 
        }
        
    } catch (e) {
        console.error(e);
        ElMessage.error('获取播客失败');
    } finally {
        userPodcastLoading.value = false;
    }
};

const fetchUserPlaylists = async () => {
    if (!currentApi.value || !playerStore.userProfile?.userId) return;
    
    userPlaylistLoading.value = true;
    try {
        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        
        const limit = 10;
        const offset = (userPlaylistPage.value - 1) * limit;

        const [listRes, countRes] = await Promise.all([
            proxyRequest(`${baseUrl}/user/playlist?uid=${playerStore.userProfile.userId}&limit=${limit}&offset=${offset}&cookie=${cookieEncoded}`, 'GET', headers, {}),
            proxyRequest(`${baseUrl}/user/subcount?cookie=${cookieEncoded}`, 'POST', headers, {}) // subcount often needs POST
        ]);

        if (listRes.data?.playlist) {
            userPlaylists.value = listRes.data.playlist;
        }
        
        if (countRes.data) {
             userPlaylistTotal.value = (countRes.data.createdPlaylistCount || 0) + (countRes.data.subPlaylistCount || 0);
        }
    } catch (e) {
        ElMessage.error('获取用户歌单失败');
    } finally {
        userPlaylistLoading.value = false;
    }
};

const handleUserPageChange = (page: number) => {
    userPlaylistPage.value = page;
    fetchUserPlaylists();
};

const handleDeletePlaylist = async (playlist: any) => {
    if (!currentApi.value) return;
    
    // Check if user is the owner
    if (playerStore.userProfile?.userId !== playlist.userId) {
        ElMessage.warning('只能删除自己创建的歌单');
        return;
    }

    try {
        await ElMessageBox.confirm(
            `确定要删除歌单 "${playlist.name}" 吗？此操作无法撤销。`,
            '删除确认',
            {
                confirmButtonText: '删除',
                cancelButtonText: '取消',
                type: 'warning',
            }
        );

        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        
        // Call delete API
        const res = await proxyRequest(`${baseUrl}/playlist/delete?id=${playlist.id}&cookie=${cookieEncoded}`, 'POST', headers, {});
        
        if (res.data?.code === 200) {
            ElMessage.success('删除成功');
            fetchUserPlaylists(); // Refresh list
        } else {
             ElMessage.error(res.data?.msg || '删除失败');
        }

    } catch (e) {
        if (e !== 'cancel') {
             ElMessage.error('删除操作失败');
             console.error(e);
        }
    }
};

const handleUserPodcastPageChange = (page: number) => {
    userPodcastPage.value = page;
    fetchUserPodcasts();
};

const openPodcast = (podcast: any) => {
    openDjRadio(podcast);
};

const fetchPodcastPrograms = async (radio: any, offset: number, limit: number) => {
    if (!currentApi.value) return;
    
    playlistLoading.value = true;
    try {
        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        
        const res = await proxyRequest(`${baseUrl}/dj/program?rid=${radio.id}&limit=${limit}&offset=${offset}&cookie=${cookieEncoded}`, 'GET', headers, {});
        
        if (res.data?.programs) {
            const tracks = res.data.programs
                .map((p: any) => ({
                    id: p?.mainSong?.id,
                    name: p?.name || p?.mainSong?.name || '播客节目',
                    ar: p?.dj ? [{ name: p.dj.nickname }] : [],
                    al: { ...radio, picUrl: p?.coverUrl },
                    dt: p?.duration || p?.mainSong?.duration,
                    picUrl: p?.coverUrl
                }))
                .filter((track: any) => track.id !== undefined && track.id !== null);
            
            for (let i = 0; i < tracks.length; i++) {
                if (offset + i < playlistTracks.value.length) {
                    playlistTracks.value[offset + i] = tracks[i];
                }
            }
        }
    } catch (e) {
        console.error(e);
        ElMessage.error('加载更多播客失败');
    } finally {
        playlistLoading.value = false;
    }
};

const openDjRadio = async (radio: any) => {
    if (!currentApi.value) return;
    currentPlaylist.value = { 
        name: radio.name, 
        coverImgUrl: radio.picUrl,
        type: 'podcast',
        radio: radio
    };
    enterPlaylistView();
    playlistLoading.value = true;
    playlistTracks.value = [];
    playlistPage.value = 1;
    totalPlaylistTracks.value = 0;

    try {
        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        
        const res = await proxyRequest(`${baseUrl}/dj/program?rid=${radio.id}&limit=50&offset=0&cookie=${cookieEncoded}`, 'GET', headers, {});
        
        if (res.data?.count) {
             totalPlaylistTracks.value = res.data.count;
             // Initialize array with holes
             playlistTracks.value = new Array(res.data.count).fill(undefined);
        }

        if (res.data?.programs) {
            const tracks = res.data.programs
                .map((p: any) => ({
                    id: p?.mainSong?.id, // Use mainSong id for playback
                    name: p?.name || p?.mainSong?.name || '播客节目',
                    ar: p?.dj ? [{ name: p.dj.nickname }] : [],
                    al: { ...radio, picUrl: p?.coverUrl },
                    dt: p?.duration || p?.mainSong?.duration,
                    picUrl: p?.coverUrl
                }))
                .filter((track: any) => track.id !== undefined && track.id !== null);
            
            // If we didn't get count (sometimes happens?), assume length
            if (totalPlaylistTracks.value === 0) {
                 totalPlaylistTracks.value = tracks.length;
                 playlistTracks.value = tracks;
            } else {
                 // Fill first 50
                 for (let i = 0; i < tracks.length; i++) {
                     playlistTracks.value[i] = tracks[i];
                 }
            }
        }
    } catch (e) {
        ElMessage.error('获取播客内容失败');
        console.error(e);
    } finally {
        playlistLoading.value = false;
    }
};

watch(playlistPage, (newPage) => {
    if (currentPlaylist.value?.type === 'podcast' && currentPlaylist.value.radio) {
        const start = (newPage - 1) * 10;
        // Check if data exists at start (and maybe end of page)
        if (!playlistTracks.value[start]) {
             const batchSize = 50;
             const offset = Math.floor(start / batchSize) * batchSize;
             fetchPodcastPrograms(currentPlaylist.value.radio, offset, batchSize);
        }
    }
});

// Watch for view mode request from App.vue
watch(() => playerStore.viewModeRequest, (val) => {
    if (val === 'mine') {
        if (!playerStore.userProfile) {
            ElMessage.warning('请先登录');
            playerStore.showLoginDialog = true;
            playerStore.viewModeRequest = '';
            return;
        }
        openMore('mine');
        playerStore.viewModeRequest = ''; 
    }
});

/*
 * 首页音乐卡片的四个入口用 /music?view=radar|recommend|rank 指过来。
 * 音乐接口列表是异步拉取的，openMore 又要求 currentApi 就绪，
 * 所以先挂起，等 currentApi 到位再执行一次。
 */
const pendingViewMode = ref('');

const applyPendingViewMode = () => {
    const mode = pendingViewMode.value;
    if (!mode) return;

    // 每日推荐就是默认首页，不依赖音乐接口列表
    if (mode === 'home') {
        pendingViewMode.value = '';
        viewMode.value = 'home';
        layoutStore.setPageInfo('在线播放', true, goBack);
        return;
    }

    if (!currentApi.value) return;
    pendingViewMode.value = '';
    openMore(mode as 'radar' | 'recommend' | 'rank');
};

watch(
    () => route.query.view,
    (val) => {
        const mode = String(val || '');
        if (mode === 'home' || mode === 'radar' || mode === 'recommend' || mode === 'rank') {
            pendingViewMode.value = mode;
            applyPendingViewMode();
        }
    },
    { immediate: true }
);

watch(currentApi, applyPendingViewMode);

// Watch mineSubMode to fetch data
watch(mineSubMode, (val) => {
    if (viewMode.value === 'mine') {
        if (val === 'playlist' && userPlaylists.value.length === 0) {
            fetchUserPlaylists();
        } else if (val === 'podcast' && userPodcasts.value.length === 0) {
            fetchUserPodcasts();
        }
    }
});

// Watch user profile to fetch playlists
watch(() => playerStore.userProfile, (newVal) => {
    if (newVal) {
        fetchUserPlaylists();
    }
}, { immediate: true });

/*
 * 在播放页收藏 / 取消收藏后回到音乐页：把「我的歌单」重新拉一遍，
 * 否则列表（含喜欢的音乐那张卡）还是收藏之前的数据，看着像没收藏上。
 */
watch(() => playerStore.likeRevision, () => {
    if (playerStore.userProfile?.userId) fetchUserPlaylists();
});

const likedPlaylistCover = computed(() => {
    if (userPlaylists.value.length > 0) {
        return userPlaylists.value[0].coverImgUrl;
    }
    return '';
});

// --- Personalized Actions ---
const checkLogin = () => {
    if (!playerStore.userProfile) {
        ElMessage.warning('请先登录');
        playerStore.showLoginDialog = true;
        return false;
    }
    return true;
};

const handleDailyRecommend = async () => {
    if (!checkLogin()) return;
    if (!currentApi.value) return;
    
    currentPlaylist.value = { name: '每日推荐', coverImgUrl: PLAYLIST_FALLBACK_COVER };
    enterPlaylistView();
    playlistLoading.value = true;
    playlistTracks.value = [];
    playlistPage.value = 1;
    
    try {
        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        
        const res = await proxyRequest(`${baseUrl}/recommend/songs?cookie=${cookieEncoded}`, 'GET', headers, {});
        if (res.data?.data?.dailySongs) {
             playlistTracks.value = res.data.data.dailySongs;
             totalPlaylistTracks.value = playlistTracks.value.length;
             const firstCover =
                 playlistTracks.value[0]?.al?.picUrl ||
                 playlistTracks.value[0]?.album?.picUrl ||
                 playlistTracks.value[0]?.picUrl;
             if (firstCover) {
                 currentPlaylist.value = { ...currentPlaylist.value, coverImgUrl: firstCover };
             }
        }
    } catch (e) {
        ElMessage.error('获取每日推荐失败');
    } finally {
        playlistLoading.value = false;
    }
};



const handleLikedMusic = async () => {
    if (!checkLogin()) return;
    
    // Check if we have user playlists
    if (userPlaylists.value.length === 0) {
        await fetchUserPlaylists();
    }
    
    if (userPlaylists.value.length > 0) {
        openPlaylist(userPlaylists.value[0]);
    } else {
        ElMessage.warning('未找到喜欢的音乐歌单');
    }
};

// --- API Selection Logic ---
const findBestApi = async () => {
  checkingApi.value = true;
  try {
      const apis = await getMusicApis();
      
      const valid = apis.map((api: any) => {
          let baseUrl = api.url.trim();
          if (baseUrl.endsWith('/')) baseUrl = baseUrl.slice(0, -1);
          return {
              ...api,
              baseUrl,
              friendly_name: api.name // Map name to friendly_name for UI
          };
      });

      if (valid.length > 0) {
          availableApis.value = valid;

          // 按本次拿到的顺序编号，界面上只出现「路线 N」
          const numbers: Record<string, number> = {};
          valid.forEach((api: any, index: number) => {
              numbers[lineKey(api)] = index + 1;
          });
          lineNumbers.value = numbers;
           
          // Default to the first one (backend already sorts by latency)
          let bestApi = valid[0];
          
          // Try to restore from playerStore if available
          if (playerStore.apiUrl) {
             const savedUrl = playerStore.apiUrl.trim().replace(/\/$/, '');
             const found = valid.find(a => a.baseUrl === savedUrl);
             if (found) bestApi = found;
          }
          
          currentApi.value = bestApi;
          playerStore.setApiUrl(bestApi.url);
          
          initData();
      } else {
          ElMessage.error('无可用 API 接口，请在后台添加');
          availableApis.value = [];
      }
  } catch (e) {
      console.error('Failed to load music APIs:', e);
      ElMessage.error('加载接口列表失败');
  } finally {
      checkingApi.value = false;
  }
};

const handleSwitchApi = (api: any) => {
    if (!api || api.id === currentApi.value?.id) return;
    currentApi.value = api;
    playerStore.setApiUrl(api.url);
    ElMessage.success(`已切换至 ${lineLabel(api)}`);
    initData();
};

// --- Data Fetching ---
const initData = async () => {
  fetchUserProfile();
  fetchDiscovery();
};



const fetchDiscovery = async (forceRefresh = false) => {
   if (!currentApi.value) return;
   
   const CACHE_KEY = 'discovery_data';
   
   if (!forceRefresh) {
       const cached = musicCache.get<any>(CACHE_KEY);
       if (cached) {
           radarPlaylists.value = cached.radar;
           recommendPlaylists.value = cached.recommend;
           topList.value = cached.topList;
           return;
       }
   }
   
   radarLoading.value = true;
   recommendLoading.value = true;
   
   const baseUrl = currentApi.value.baseUrl;
   
   try {
       const [radarRes, recRes, topRes] = await Promise.all([
           proxyRequest(`${baseUrl}/personalized?limit=7`, 'GET', {}, null), // Radar/Personalized
           proxyRequest(`${baseUrl}/personalized/newsong?limit=7`, 'GET', {}, null), // Actually recommended songs, but let's use playlists
           proxyRequest(`${baseUrl}/toplist/detail`, 'GET', {}, null)
       ]);

       const radar = radarRes.data?.result || [];
       let recommend = [];
       
       // Try Highquality for recommended
       const hqRes = await proxyRequest(`${baseUrl}/top/playlist/highquality?limit=7`, 'GET', {}, null);
       if (hqRes.data?.playlists) {
           recommend = hqRes.data.playlists;
       } else if (recRes.data?.result) {
           recommend = recRes.data.result;
       }

       const tops = topRes.data?.list || [];

       radarPlaylists.value = radar;
       recommendPlaylists.value = recommend;
       topList.value = tops;
       
       musicCache.set(CACHE_KEY, {
           radar,
           recommend,
           topList: tops
       });

   } catch (e) {
       console.error('Fetch discovery failed', e);
       // Fallback to cache if refresh failed
       if (forceRefresh) {
           const cached = musicCache.get<any>(CACHE_KEY);
           if (cached) {
               radarPlaylists.value = cached.radar;
               recommendPlaylists.value = cached.recommend;
               topList.value = cached.topList;
               ElMessage.warning('刷新失败，已恢复缓存数据');
           }
       }
   } finally {
       radarLoading.value = false;
       recommendLoading.value = false;
   }
};

// --- Login Logic ---
const getCookie = () => localStorage.getItem('netease_cookie') || '';

const fetchUserProfile = async () => {
  const cookie = getCookie();
  
  if (!cookie || !currentApi.value) {
      return;
  }

  playerStore.setCookie(cookie);

  try {
      const baseUrl = currentApi.value.baseUrl;
      const headers = { Cookie: cookie };
      const cookieEncoded = encodeURIComponent(cookie);
      
      const res = await proxyRequest(`${baseUrl}/login/status?timestamp=${Date.now()}&cookie=${cookieEncoded}`, 'POST', headers, {});
      
      const data = res.data?.data || res.data;

      if (data?.profile) {
          playerStore.setUserProfile(data.profile);
      } else if (data?.account?.id) {
          // Fetch detail
          const detailRes = await proxyRequest(`${baseUrl}/user/detail?uid=${data.account.id}&cookie=${cookieEncoded}`, 'GET', headers, {});
            
            if (detailRes.data?.profile) {
                playerStore.setUserProfile(detailRes.data.profile);
            } else {
                console.warn('[MusicView] Profile MISSING in user detail response');
                // Try to construct basic profile from account if available in detail or status
                if (data.account) {
                     playerStore.setUserProfile({
                         userId: data.account.id,
                         nickname: data.account.userName || '用户',
                         avatarUrl: '' // No avatar in account usually
                     });
                }
            }
        } else {
            console.warn('[MusicView] No profile or account ID found in status');
        }
  } catch (e) {
      console.error('[MusicView] Profile fetch failed', e);
  }
};

// Watch for login dialog request
watch(() => playerStore.showLoginDialog, (val) => {
  if (val) {
    openLogin();
  }
});

const openLogin = async () => {
  if (!currentApi.value) {
     ElMessage.warning('API 未就绪');
     playerStore.showLoginDialog = false;
     return;
  }
  loginStatus.value = '正在获取二维码...';
  qrImg.value = '';
  
  try {
      const baseUrl = currentApi.value.baseUrl;
      const keyRes = await proxyRequest(`${baseUrl}/login/qr/key?timestamp=${Date.now()}`, 'GET', {}, null);
      if (keyRes.data?.data?.unikey) {
          unikey = keyRes.data.data.unikey;
          const createRes = await proxyRequest(`${baseUrl}/login/qr/create?key=${unikey}&qrimg=true&timestamp=${Date.now()}`, 'GET', {}, null);
          if (createRes.data?.data?.qrimg) {
              qrImg.value = createRes.data.data.qrimg;
              loginStatus.value = '请使用网易云音乐APP扫码';
              checkLoginStatus();
          }
      }
  } catch (e) {
      loginStatus.value = '获取失败，请重试';
  }
};

const checkLoginStatus = () => {
   if (loginTimer) clearTimeout(loginTimer);
   loginTimer = setTimeout(async () => {
       if (!playerStore.showLoginDialog) return;
       try {
           const baseUrl = currentApi.value.baseUrl;
           const res = await proxyRequest(`${baseUrl}/login/qr/check?key=${unikey}&timestamp=${Date.now()}`, 'GET', {}, null);
           const code = res.data?.code;
           if (code === 800) {
               loginStatus.value = '二维码已过期';
               // Timer stops here, user needs to refresh
           } else if (code === 801) {
               checkLoginStatus();
           } else if (code === 802) {
               loginStatus.value = '扫码成功，请确认';
               checkLoginStatus();
           } else if (code === 803) {
               loginStatus.value = '登录成功';
               const cookie = res.data.cookie;
               localStorage.setItem('netease_cookie', cookie);
               playerStore.setCookie(cookie);
               playerStore.showLoginDialog = false;
               fetchUserProfile();
               ElMessage.success('登录成功');
           }
       } catch (e) {
           checkLoginStatus();
       }
   }, 3000);
};

const refreshLogin = () => {
    openLogin();
};

const handleUserCommand = (cmd: string) => {
    if (cmd === 'logout') {
        localStorage.removeItem('netease_cookie');
        playerStore.setCookie('');
        playerStore.setUserProfile(null);
        ElMessage.success('已退出登录');
        // Clear user playlists
        userPlaylists.value = [];
        userPodcasts.value = [];
    }
};

// Ideally clear profile on logout
watch(() => playerStore.userProfile, (val) => {
    if (!val) {
        // Logged out externally
    }
});

// --- Search Logic ---
const executeSearch = async () => {
   if (!searchKeyword.value.trim() || !currentApi.value) return;
   searchLoading.value = true;
   try {
       const baseUrl = currentApi.value.baseUrl;
       const offset = (currentPage.value - 1) * pageSize.value;
       const res = await proxyRequest(
           `${baseUrl}/search?keywords=${encodeURIComponent(searchKeyword.value)}&type=${searchType.value}&limit=${pageSize.value}&offset=${offset}`, 
           'GET', {}, null
       );
       
       if (searchType.value === 1 && res.data?.result?.songs) {
           // Fetch full song details to get correct cover images
           const songs = res.data.result.songs;
           const songIds = songs.map((s: any) => s.id).join(',');
           
           try {
               const detailRes = await proxyRequest(`${baseUrl}/song/detail?ids=${songIds}`, 'GET', {}, null);
               if (detailRes.data?.songs) {
                   searchResults.value = detailRes.data.songs;
               } else {
                   searchResults.value = songs;
               }
           } catch (e) {
               console.warn('Failed to fetch song details, using search results');
               searchResults.value = songs;
           }
           
           total.value = res.data.result.songCount || 0;
       } else if (searchType.value === 10 && res.data?.result?.albums) {
           searchResults.value = res.data.result.albums;
           total.value = res.data.result.albumCount || 0;
       } else if (searchType.value === 100 && res.data?.result?.artists) {
           searchResults.value = res.data.result.artists;
           total.value = res.data.result.artistCount || 0;
       } else {
           searchResults.value = [];
           total.value = 0;
       }
   } catch (e) {
       ElMessage.error('搜索失败');
       searchResults.value = [];
       total.value = 0;
   } finally {
       searchLoading.value = false;
   }
};

const handleSearch = () => {
    currentPage.value = 1;
    executeSearch();
};

const handlePageChange = (page: number) => {
    currentPage.value = page;
    executeSearch();
};

const clearSearch = () => {
    searchKeyword.value = '';
    searchResults.value = [];
    total.value = 0;
    currentPage.value = 1;
    searchType.value = 1; // Reset type
};

// --- Playback & Detail Logic ---
const openAlbum = async (album: any) => {
    if (!currentApi.value) return;
    // 带上 id：刷新时可以直接重跑这个 loader
    currentPlaylist.value = { id: album.id, name: album.name, coverImgUrl: album.picUrl, type: 'album' }; // Mock playlist obj
    enterPlaylistView();
    playlistLoading.value = true;
    playlistTracks.value = [];
    playlistPage.value = 1;
    
    try {
        const baseUrl = currentApi.value.baseUrl;
        const res = await proxyRequest(`${baseUrl}/album?id=${album.id}`, 'GET', {}, null);
        if (res.data?.songs) {
            playlistTracks.value = res.data.songs;
            totalPlaylistTracks.value = res.data.songs.length;
        }
    } catch (e) {
        ElMessage.error('获取专辑详情失败');
    } finally {
        playlistLoading.value = false;
    }
};

const openArtist = async (artist: any) => {
    if (!currentApi.value) return;
    currentPlaylist.value = { id: artist.id, name: artist.name, coverImgUrl: artist.picUrl, type: 'artist' };
    enterPlaylistView();
    playlistLoading.value = true;
    playlistTracks.value = [];
    playlistPage.value = 1;
    
    try {
        const baseUrl = currentApi.value.baseUrl;
        const res = await proxyRequest(`${baseUrl}/artists?id=${artist.id}`, 'GET', {}, null);
        if (res.data?.hotSongs) {
            playlistTracks.value = res.data.hotSongs;
            totalPlaylistTracks.value = res.data.hotSongs.length;
        }
    } catch (e) {
        ElMessage.error('获取歌手详情失败');
    } finally {
        playlistLoading.value = false;
    }
};

const playSong = (song: any) => {
    // Switch to normal mode when playing regular songs
    playerStore.playMode = 'normal';

    // Standardize track object
    const track = {
        id: song.id,
        name: song.name,
        ar: song.ar || song.artists,
        al: song.al || song.album,
        dt: song.dt || song.duration,
        picUrl: song.al?.picUrl || song.album?.picUrl || song.coverImgUrl
    };
    
    // If playing from a list (search results or playlist), pass the whole list
    let list = [];
    if (searchResults.value.length > 0 && searchResults.value.find(s => s.id === song.id)) {
        list = searchResults.value.map(s => ({
            id: s.id,
            name: s.name,
            ar: s.ar || s.artists,
            al: s.al || s.album,
            dt: s.dt || s.duration,
            picUrl: s.al?.picUrl || s.album?.picUrl || s.coverImgUrl
        }));
    } else if (playlistTracks.value.length > 0) {
        list = playlistTracks.value.filter((item: any) => item && item.id !== undefined && item.id !== null);
    }

    playerStore.playTrack(track, list.length > 0 ? list : undefined);
};

const batchDownloadLoading = ref(false);
const isSelectionMode = ref(false);
const selectedTracks = ref<any[]>([]);
const playlistTableRef = ref();
const downloadQuality = ref<'standard' | 'higher' | 'exhigh' | 'lossless'>('lossless');

const getBitrateByQuality = (quality: 'standard' | 'higher' | 'exhigh' | 'lossless') => {
    if (quality === 'higher') return 192000;
    if (quality === 'exhigh') return 320000;
    if (quality === 'lossless') return 999000;
    return 128000;
};

const isSelected = (row: any) => selectedTracks.value.some(t => t.id === row.id);

/** 播单页总页数（每页 10 首），用于翻页控件 */
const totalPages = computed(() => Math.ceil(totalPlaylistTracks.value / 10) || 1);

const isPageAllSelected = computed(() => {
    if (pagedPlaylistTracks.value.length === 0) return false;
    return pagedPlaylistTracks.value.every(row => isSelected(row));
});

const isPageIndeterminate = computed(() => {
    if (pagedPlaylistTracks.value.length === 0) return false;
    const selectedCount = pagedPlaylistTracks.value.filter(row => isSelected(row)).length;
    return selectedCount > 0 && selectedCount < pagedPlaylistTracks.value.length;
});

const handlePageSelectAll = (val: boolean) => {
    if (val) {
        // Add all current page tracks to selection if not already selected
        pagedPlaylistTracks.value.forEach(row => {
            if (!isSelected(row)) {
                selectedTracks.value.push(row);
            }
        });
    } else {
        // Remove all current page tracks from selection
        selectedTracks.value = selectedTracks.value.filter(
            t => !pagedPlaylistTracks.value.some(p => p.id === t.id)
        );
    }
};

const toggleRowSelection = (row: any, selected: boolean) => {
    if (selected) {
        if (!isSelected(row)) {
            selectedTracks.value.push(row);
        }
    } else {
        selectedTracks.value = selectedTracks.value.filter(t => t.id !== row.id);
    }
};

const toggleSelectionMode = () => {
    isSelectionMode.value = !isSelectionMode.value;
    selectedTracks.value = [];
};

const executeBatchDownload = async () => {
    if (selectedTracks.value.length === 0) return;
    
    try {
        await ElMessageBox.confirm(
            `确定要下载选中的 ${selectedTracks.value.length} 首歌曲吗？`,
            '批量下载',
            {
                confirmButtonText: '确定',
                cancelButtonText: '取消',
                type: 'info',
            }
        );
        
        batchDownloadLoading.value = true;
        ElMessage.info('开始批量下载...');
        
        const tracks = [...selectedTracks.value];
        let successCount = 0;
        
        for (const song of tracks) {
            try {
                await downloadSong(song);
                successCount++;
                await new Promise(resolve => setTimeout(resolve, 500));
            } catch (e) {
                console.error('Batch download error', e);
            }
        }
        
        toggleSelectionMode(); // Exit selection mode after download
    } catch (e) {
        // Cancelled
    } finally {
        batchDownloadLoading.value = false;
    }
};

const downloadSong = async (song: any) => {
    if (!currentApi.value) return;
    try {
        const baseUrl = currentApi.value.baseUrl;
        const level = downloadQuality.value;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        let data: any = null;
        let url: string | undefined;

        try {
            const res = await proxyRequest(
                `${baseUrl}/song/download/url/v1?id=${song.id}&level=${level}&cookie=${cookieEncoded}`,
                'GET',
                headers,
                {}
            );
            const raw = res.data?.data;
            const d = Array.isArray(raw) ? raw[0] : raw;
            if (d && d.url) {
                data = d;
                url = d.url;
            }
        } catch (e) {
            console.warn('song.download.url.v1 failed', e);
        }

        if (!url) {
            try {
                const br = getBitrateByQuality(level);
                const res = await proxyRequest(
                    `${baseUrl}/song/url?id=${song.id}&br=${br}&cookie=${cookieEncoded}`,
                    'GET',
                    headers,
                    {}
                );
                const raw = res.data?.data;
                const d = Array.isArray(raw) ? raw[0] : raw;
                if (d && d.url) {
                    data = d;
                    url = d.url;
                }
            } catch (e) {
                console.warn('song.url fallback failed', e);
            }
        }

        if (!url) {
            try {
                const res = await proxyRequest(
                    `${baseUrl}/song/url/match?id=${song.id}&cookie=${cookieEncoded}`,
                    'GET',
                    headers,
                    {}
                );
                const raw = res.data?.data;
                const d = Array.isArray(raw) ? raw[0] : raw;
                if (d && d.url) {
                    data = d;
                    url = d.url;
                }
            } catch (e) {
                console.warn('song.url.match fallback failed', e);
            }
        }

        if (url && data) {
            let ext = 'mp3';
            if (data.type) {
                ext = data.type.toLowerCase();
            } else if (url.includes('.')) {
                const parts = url.split('.');
                const last = parts[parts.length - 1].split('?')[0];
                if (last.length <= 4) ext = last;
            }

            const artist = getArtistName(song);
            const filename = `${song.name} - ${artist}.${ext}`;

            try {
                // 优先浏览器直连下载：流量走「浏览器 ↔ CDN」，不经过服务器。
                // 实测网易云 CDN 支持 https 且 Access-Control-Allow-Origin: *，所以前端能直接取到文件。
                await downloadDirect(url, filename);
                ElMessage.success(`已开始下载: ${filename}`);
            } catch (directError) {
                // 直连失败（比如该主机只支持 http，前端取不了）时回退到服务器中转，行为与以前一致
                console.warn('直连下载失败，回退到服务器中转', directError);
                try {
                    const fallbackUrl = proxyUrl(url, filename);
                    const a = document.createElement('a');
                    a.style.display = 'none';
                    a.href = fallbackUrl;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    ElMessage.success(`已加入下载队列: ${filename}`);
                } catch (error) {
                    console.warn('Download trigger failed', error);
                    window.open(url, '_blank');
                }
            }
        } else {
            ElMessage.warning('无法获取下载链接,已尝试所有可用接口');
            ElMessage.info('建议检查 API 配置或尝试切换音质等级');
        }
    } catch (e) {
        console.error('下载出错:', e);
        ElMessage.error('下载出错,请稍后重试');
    }
};

// --- Helpers ---
const getCover = (song: any) => {
    if (!song) return '';
    let url = song.al?.picUrl || 
           song.album?.picUrl || 
           song.picUrl ||
           song.cover ||
           song.artists?.[0]?.img1v1Url || 
           song.img1v1Url || 
           '';
    return url ? url.replace(/^http:/, 'https:') : '';
};
const getArtistName = (song: any) => (song.ar || song.artists || []).map((a: any) => a.name).join(', ');
const formatDuration = (ms: number) => {
  if (!ms) return '00:00';
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};
const isVipSong = (song: any) => {
    const fee = song.fee ?? song.privilege?.fee;
    return typeof fee === 'number' && fee !== 0;
};
const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string
));
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/*
 * 这个函数的结果会走 v-html，而输入是第三方接口返回的歌名/歌手名，
 * 所以必须先转义再高亮：以前直接 replace 会把歌名里的 HTML 当标签解析；
 * 另外搜索词没转义就丢进 RegExp，用户输入 "(" 会直接抛异常把页面弄崩。
 */
const highlight = (text: string) => {
    const raw = escapeHtml(String(text ?? ''));
    const keyword = searchKeyword.value?.trim();
    if (!keyword) return raw;
    try {
        return raw.replace(new RegExp(escapeRegExp(keyword), 'gi'), match => `<span class="text-primary">${match}</span>`);
    } catch {
        return raw;
    }
};
const formatCount = (count: number) => {
    if (count > 100000000) return (count / 100000000).toFixed(1) + '亿';
    if (count > 10000) return (count / 10000).toFixed(1) + '万';
    return count;
};

const openPlaylist = async (list: any, options: { fresh?: boolean } = {}) => {
    if (!currentApi.value) return;
    currentPlaylist.value = list;
    enterPlaylistView();
    playlistLoading.value = true;
    playlistTracks.value = [];
    playlistPage.value = 1;
    
    try {
        const baseUrl = currentApi.value.baseUrl;
        const cookie = getCookie();
        const headers = cookie ? { Cookie: cookie } : {};
        const cookieEncoded = cookie ? encodeURIComponent(cookie) : '';
        // 刷新时带时间戳，绕开接口两分钟的缓存
        const stamp = options.fresh ? `&timestamp=${Date.now()}` : '';
        const res = await proxyRequest(`${baseUrl}/playlist/detail?id=${list.id}&cookie=${cookieEncoded}${stamp}`, 'GET', headers, {});
        if (res.data?.playlist?.tracks) {
            playlistTracks.value = res.data.playlist.tracks.map((t: any) => ({
                id: t.id,
                name: t.name,
                ar: t.ar,
                al: t.al,
                dt: t.dt
            }));
            totalPlaylistTracks.value = playlistTracks.value.length;
        }
    } catch (e) {
        ElMessage.error('获取歌单详情失败');
    } finally {
        playlistLoading.value = false;
    }
};

/*
 * 刷新当前播单：网易云接口对相同地址有两分钟缓存，
 * 刚收藏 / 刚改过的歌单可能还是旧数据，这里带时间戳重拉一次。
 */
const playlistRefreshing = ref(false);

const refreshCurrentPlaylist = async () => {
    const list = currentPlaylist.value;
    if (!list || !currentApi.value || playlistRefreshing.value) return;

    playlistRefreshing.value = true;
    try {
        if (list.type === 'podcast' && list.radio) {
            await openDjRadio(list.radio);
        } else if (list.type === 'album' && list.id) {
            await openAlbum(list);
        } else if (list.type === 'artist' && list.id) {
            await openArtist(list);
        } else if (list.name === '每日推荐') {
            await handleDailyRecommend();
        } else if (list.id) {
            await openPlaylist(list, { fresh: true });
        }
        ElMessage.success('已刷新');
    } catch (e) {
        console.error(e);
        ElMessage.error('刷新失败');
    } finally {
        playlistRefreshing.value = false;
    }
};

let ticking = false;

const checkScrollPosition = () => {
  if (!pageHeaderRef.value) return;
  const el = (pageHeaderRef.value as any).$el || pageHeaderRef.value;
  if (!el || !el.getBoundingClientRect) return;

  const rect = el.getBoundingClientRect();
  layoutStore.setHeaderState(rect.bottom < 60);
};

const handleScroll = () => {
  if (!ticking) {
    window.requestAnimationFrame(() => {
      checkScrollPosition();
      ticking = false;
    });
    ticking = true;
  }
};

onMounted(async () => {
    document.documentElement.classList.add('no-scrollbar');
    
    findBestApi();

    window.addEventListener('scroll', handleScroll);
    window.addEventListener('resize', checkMobile);
    checkMobile();
    layoutStore.setPageInfo('在线播放', true, goBack);
});

onUnmounted(() => {
    document.documentElement.classList.remove('no-scrollbar');
    if (loginTimer) clearTimeout(loginTimer);
    window.removeEventListener('scroll', handleScroll);
    window.removeEventListener('resize', checkMobile);
    layoutStore.reset();
});
</script>

<style scoped>
.music-view {
  max-width: 1200px;
  margin: 0 auto;
}
.mb-4 { margin-bottom: 20px; }
.mt-3 { margin-top: 12px; }
.mt-4 { margin-top: 20px; }
.cursor-pointer { cursor: pointer; }
.pagination-container {
  display: flex;
  justify-content: center;
  padding-bottom: 20px;
}
.text-center { text-align: center; }
.py-10 { padding-top: 40px; padding-bottom: 40px; }
.text-gray-500 { color: var(--el-text-color-secondary); }
.mr-1 { margin-right: 4px; }
.mr-3 { margin-right: 12px; }
.flex-center { display: flex; align-items: center; }

:deep(.el-page-header__content) {
  display: flex;
  align-items: center;
}

.api-actions {
  display: flex;
  align-items: center;
}
.username {
  font-size: 14px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.search-box {
  display: flex;
  justify-content: center;
}
.search-input {
  max-width: 600px;
  width: 100%;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}
.section-header h3 {
  position: relative;
  margin: 0;
  padding-left: 12px;
  font-size: 17px;
  font-weight: 600;
}

/* 栏目标题前的短色条：与首页卡片标题保持同一套视觉语言 */
.section-header h3::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 4px;
  height: 15px;
  border-radius: 4px;
  background-color: var(--el-color-primary);
}

.playlist-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 20px;
}

.playlist-card {
  cursor: pointer;
}
.cover-wrapper {
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: var(--el-box-shadow-light);
  margin-bottom: 8px;
}
.playlist-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.play-count {
  position: absolute;
  top: 4px;
  right: 4px;
  background: rgba(0,0,0,0.5);
  color: white;
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  gap: 2px;
}

.delete-btn-wrapper {
  position: absolute;
  bottom: 4px;
  right: 4px;
  background: rgba(0, 0, 0, 0.5);
  color: white;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: all 0.2s;
  z-index: 10;
}

.delete-btn-wrapper:hover {
  background: rgba(255, 0, 0, 0.8);
  transform: scale(1.1);
}

.playlist-card:hover .delete-btn-wrapper {
  opacity: 1;
}

@media (max-width: 768px) {
  .delete-btn-wrapper {
    opacity: 1;
    background: rgba(0, 0, 0, 0.6);
  }
}

.playlist-name {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.rank-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 20px;
}
.rank-card {
  background: var(--el-bg-color);
  border-radius: 12px;
  padding: 16px;
  display: flex;
  gap: 16px;
  box-shadow: none;
  cursor: pointer;
  transition: transform 0.2s;
  position: relative; /* Ensure relative positioning for ::after */
}
.rank-card::after {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  border: 4px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  pointer-events: none;
  box-sizing: border-box;
  z-index: 10;
}
.rank-cover-wrapper {
  width: 100px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rank-cover {
  width: 100px;
  height: 100px;
  border-radius: 8px;
}
.rank-songs {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  font-size: 12px;
  overflow: hidden;
}
.rank-song-row {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rank-num {
  font-weight: bold;
  margin-right: 6px;
  color: var(--el-text-color-secondary);
}

.song-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.song-item {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background: var(--el-bg-color);
  border-radius: 8px;
  gap: 12px;
  cursor: pointer;
  transition: background-color 0.2s;
}
.song-item:hover {
  background-color: var(--el-fill-color-light);
}
.song-cover {
  width: 48px;
  height: 48px;
  border-radius: 4px;
  flex-shrink: 0;
}
.song-info {
  flex: 1;
  overflow: hidden;
}
.song-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.song-name {
  font-weight: 500;
  font-size: 14px;
  margin-bottom: 4px;
}
.song-vip-badge {
  font-size: 10px;
  padding: 0 4px;
  border-radius: 3px;
  background-color: var(--el-color-danger);
  color: #fff;
  line-height: 1.4;
  flex-shrink: 0;
}
.song-artist {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.song-action {
  display: flex;
  gap: 8px;
}

.song-row-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.login-container {
  text-align: center;
  padding: 20px 0;
}
.qr-wrapper {
  position: relative;
  width: 180px;
  height: 180px;
  margin: 0 auto 16px;
}
.qr-wrapper img {
  width: 100%;
  height: 100%;
  display: block;
}
.qr-wrapper img.expired {
  opacity: 0.2;
}
.qr-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background: rgba(0,0,0,0.05);
  cursor: pointer;
  color: var(--el-text-color-primary);
  font-weight: 500;
}
.qr-code img {
}
.qr-status {
  font-size: 14px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 768px) {
  .rank-grid { grid-template-columns: 1fr; }
}

.album-grid, .artist-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 20px;
  padding: 10px 0;
}

.album-card, .artist-card {
  cursor: pointer;
  text-align: center;
}

.album-cover, .artist-cover {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 8px;
  box-shadow: var(--el-box-shadow-light);
  margin-bottom: 8px;
}
.artist-cover {
  border-radius: 50%;
}

.album-name, .artist-name {
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.4;
}
.album-artist {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.personalized-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 20px;
}

.personalized-card {
  display: flex;
  align-items: center;
  padding: 16px;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
  background: var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}
.personalized-card:hover {
  box-shadow: var(--el-box-shadow);
}

/* 去掉粉/紫/青高饱和渐变，改用中性面色 + 语义色图标 */
.daily-card,
.fm-card,
.like-card {
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
}

.daily-card .card-icon { color: var(--el-color-danger); }
.fm-card .card-icon { color: var(--el-color-primary); }
.like-card .card-icon { color: var(--el-color-success); }

.card-icon {
  font-size: 32px;
  margin-right: 16px;
  display: flex;
  align-items: center;
}

.card-text {
  flex: 1;
}

.card-title {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 4px;
}

.card-desc {
  font-size: 12px;
  opacity: 0.9;
}

.personalized-grid-v2 {
  display: grid;
  grid-template-columns: minmax(0, 0.86fr) minmax(0, 1.34fr);
  gap: 16px;
}

.left-col {
  display: grid;
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.right-col {
  min-width: 0;
}

.personalized-card-v2 {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  box-sizing: border-box;
  min-height: 100px;
  padding: 18px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background:
    radial-gradient(
      circle at 100% 0%,
      color-mix(in srgb, var(--el-color-primary) 13%, transparent) 0%,
      transparent 48%
    ),
    linear-gradient(
      145deg,
      color-mix(in srgb, var(--el-fill-color-light) 86%, var(--el-bg-color)) 0%,
      var(--el-bg-color) 100%
    );
  box-shadow: var(--el-box-shadow-lighter);
  cursor: pointer;
  overflow: hidden;
  transition:
    transform 0.22s ease,
    border-color 0.22s ease,
    box-shadow 0.22s ease;
}

.personalized-card-v2:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--el-color-primary) 32%, var(--el-border-color));
  box-shadow: var(--card-shadow-hover);
}

.card-icon-wrapper {
  position: relative;
  display: grid;
  place-items: center;
  width: 54px;
  height: 54px;
  flex: none;
  border: 1px solid color-mix(in srgb, var(--el-color-primary) 18%, var(--el-border-color-lighter));
  border-radius: 14px;
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 12%, var(--el-fill-color));
}

.daily-icon {
  color: var(--el-color-primary);
}

.daily-date {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: grid;
  place-items: center;
  min-width: 21px;
  height: 21px;
  padding: 0 4px;
  border-radius: 7px;
  background: var(--el-color-primary);
  color: var(--el-color-white, #fff);
  box-shadow: 0 3px 8px color-mix(in srgb, var(--el-color-primary) 34%, transparent);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}

.like-icon-wrapper {
  overflow: hidden;
  background: color-mix(in srgb, var(--el-color-primary) 12%, var(--el-fill-color));
}

.like-icon {
  color: var(--el-color-primary);
}

.like-cover {
  width: 100%;
  height: 100%;
  border-radius: inherit;
}

.card-text-v2 {
  flex: 1;
  min-width: 0;
}

.card-title-v2 {
  margin-bottom: 4px;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.card-desc-v2 {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
}

.card-arrow {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  border-radius: 50%;
  color: var(--el-text-color-placeholder);
  background: color-mix(in srgb, var(--el-fill-color) 78%, transparent);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    transform 0.2s ease;
}

.personalized-card-v2:hover .card-arrow {
  color: var(--el-color-primary);
  background: color-mix(in srgb, var(--el-color-primary) 15%, transparent);
  transform: translateX(2px);
}

/* FM Card Specifics */
.fm-card-v2 {
  position: relative;
  display: flex;
  box-sizing: border-box;
  min-height: 212px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 16px;
  overflow: hidden;
  cursor: pointer;
  background:
    radial-gradient(circle at 12% 30%, rgba(70, 132, 255, 0.22), transparent 38%),
    radial-gradient(circle at 86% 76%, rgba(104, 227, 157, 0.12), transparent 44%),
    #10131a;
  box-shadow: 0 14px 34px -26px rgba(0, 0, 0, 0.8);
  transition:
    transform 0.22s ease,
    border-color 0.22s ease,
    box-shadow 0.22s ease;
}

.fm-card-v2:hover {
  transform: translateY(-2px);
  border-color: rgba(255, 255, 255, 0.25);
  box-shadow: 0 20px 44px -26px rgba(0, 0, 0, 0.85);
}

.fm-card-v2::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background: linear-gradient(
    105deg,
    rgba(8, 10, 14, 0.92) 0%,
    rgba(8, 10, 14, 0.64) 52%,
    rgba(8, 10, 14, 0.74) 100%
  );
}

.fm-bg-blur {
  position: absolute;
  inset: 0;
  z-index: 0;
  background-size: cover;
  background-position: center;
  filter: blur(44px) saturate(1.25) brightness(0.72);
  transform: scale(1.18);
}

.fm-content {
  position: relative;
  z-index: 2;
  flex: 1;
  min-width: 0;
  padding: 18px;
  display: flex;
  align-items: center;
  gap: 18px;
}

.fm-cover-wrapper {
  position: relative;
  width: 132px;
  height: 132px;
  flex-shrink: 0;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.32);
}

.fm-cover {
  display: block;
  width: 100%;
  height: 100%;
}

.fm-cover-placeholder {
  width: 100%;
  height: 100%;
  background: #252930;
}

.fm-cover-error {
  display: grid;
  place-items: center;
  color: rgba(255, 255, 255, 0.62);
  background:
    radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.13), transparent 44%),
    linear-gradient(145deg, #2a303a, #171b22);
}

.fm-tag {
  position: absolute;
  top: 8px;
  left: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 999px;
  background: rgba(8, 10, 14, 0.68);
  color: #fff;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.1;
  letter-spacing: 0.01em;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}

.fm-live-dot {
  width: 5px;
  height: 5px;
  flex: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.58);
}

.fm-card-v2.is-playing .fm-live-dot {
  background: #68e39d;
  box-shadow: 0 0 0 3px rgba(104, 227, 157, 0.16);
  animation: fm-live-pulse 1.8s ease-in-out infinite;
}

@keyframes fm-live-pulse {
  0%,
  100% {
    opacity: 0.65;
  }
  50% {
    opacity: 1;
  }
}

.fm-info-controls {
  flex: 1;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-width: 0;
  min-height: 0;
  overflow: visible;
}

.fm-info {
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.fm-title {
  display: -webkit-box;
  margin-bottom: 5px;
  overflow: hidden;
  font-size: 22px;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: #fff;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.fm-artist {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  font-size: 13.5px;
  line-height: 1.4;
  color: rgba(255, 255, 255, 0.74);
}

.fm-album {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 3px;
  overflow: hidden;
  font-size: 12px;
  line-height: 1.35;
  color: rgba(255, 255, 255, 0.54);
}

.text-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
  min-width: 0;
}

.fm-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  margin-left: auto;
}

.fm-btn-play {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #fff;
  transition: transform 0.18s ease, color 0.18s ease;
}

.fm-btn-play:hover {
  background: transparent;
  color: #fff;
  transform: scale(1.06);
}

.fm-play-icon {
  font-size: 46px;
  filter: drop-shadow(0 5px 12px rgba(0, 0, 0, 0.34));
}

.fm-btn-sub {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  padding: 0;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.82);
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease,
    transform 0.18s ease;
}

.fm-btn-sub:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.28);
  color: #fff;
  transform: translateY(-1px);
}

@media (max-width: 768px) {
  .personalized-grid-v2 {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .left-col {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: none;
    gap: 10px;
  }

  .personalized-card-v2 {
    min-height: 118px;
    padding: 14px;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 9px;
  }

  .card-icon-wrapper {
    width: 44px;
    height: 44px;
    border-radius: 12px;
  }

  .daily-icon {
    font-size: 28px !important;
  }

  .daily-date {
    right: -3px;
    bottom: -3px;
    min-width: 18px;
    height: 18px;
    border-radius: 6px;
    font-size: 10px;
  }

  .card-title-v2 {
    margin-bottom: 2px;
    font-size: 14px;
  }

  .card-desc-v2 {
    display: -webkit-box;
    white-space: normal;
    font-size: 11.5px;
    line-height: 1.35;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .card-arrow {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 24px;
    height: 24px;
  }

  .fm-card-v2 {
    min-height: 158px;
  }

  .fm-content {
    height: auto;
    padding: 14px;
    gap: 14px;
  }

  .fm-cover-wrapper {
    width: 96px;
    height: 96px;
    border-radius: 12px;
  }

  .fm-title {
    margin-bottom: 4px;
    font-size: 18px;
    -webkit-line-clamp: 1;
  }

  .fm-artist {
    font-size: 12px;
  }

  .fm-album {
    margin-top: 2px;
    font-size: 11.5px;
  }

  .fm-info-controls {
    flex-direction: row;
    align-items: center;
    gap: 10px;
    height: auto;
    overflow: visible;
  }

  .fm-info {
    flex: 1;
    min-width: 0;
  }

  .fm-controls {
    gap: 6px;
  }

  .fm-btn-play {
    width: 40px;
    height: 40px;
  }

  .fm-play-icon {
    font-size: 40px;
  }

  .fm-btn-sub {
    width: 34px;
    height: 34px;
  }

  .fm-btn-trash {
    display: none;
  }
}

/* ---------- 播单页 ---------- */
.pl-view {
  --pl-bottom-space: 18px;
  max-width: 1200px;
  height: calc(100dvh - 80px);
  box-sizing: border-box;
  margin: 0 auto -100px;
  padding: 8px 20px var(--pl-bottom-space);
}

.pl-view.has-player-bar {
  --pl-bottom-space: 92px;
}

.pl-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 14px;
  box-sizing: border-box;
}

/* 歌单信息条：封面 + 名称 + 操作，一次排开 */
.pl-hero {
  display: flex;
  flex: none;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 14px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background-color: var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}

.pl-cover {
  width: 84px;
  height: 84px;
  flex-shrink: 0;
  border-radius: 12px;
  background-color: var(--el-fill-color-light);
}

.pl-cover-fallback {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  color: var(--el-text-color-placeholder);
  background:
    radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--el-color-primary) 16%, transparent), transparent 52%),
    var(--el-fill-color-light);
}

.pl-info {
  flex: 1;
  min-width: 0;
}

.pl-name {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pl-meta {
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--el-text-color-secondary);
}

.pl-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.pl-quality {
  /* 和两侧按钮同高（全局控件高度 36px），宽度收到 96px 刚好放下「无损」+ 箭头 */
  width: 96px;
}

.pl-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

.pl-skeleton {
  height: 100%;
  overflow: hidden;
  padding: 8px 14px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 14px;
  background: var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}

.pl-skeleton-row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 60px;
  padding: 0 2px;
}

.pl-skeleton-row :deep(.el-skeleton__item) {
  flex: none;
}

.pl-skeleton-index {
  width: 20px !important;
  height: 13px !important;
}

.pl-skeleton-cover {
  width: 40px !important;
  height: 40px !important;
  border-radius: 10px !important;
}

.pl-skeleton-copy {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  gap: 7px;
}

.pl-skeleton-name {
  width: min(42%, 260px) !important;
  height: 14px !important;
}

.pl-skeleton-artist {
  width: min(26%, 160px) !important;
  height: 11px !important;
}

.pl-skeleton-duration {
  width: 38px !important;
  height: 12px !important;
}

.pl-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 18px 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

/* 序号列：两位数（10）不许折行，居中 + 等宽数字 */
.pl-list :deep(.pl-index-cell .cell) {
  white-space: nowrap;
  padding: 0 2px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.pl-pager {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: 4px;
  padding-left: 8px;
  border-left: 1px dashed var(--el-border-color-light);
}

.pl-page-num {
  min-width: 38px;
  text-align: center;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

@media (max-width: 768px) {
  .pl-view {
    padding-right: 14px;
    padding-left: 14px;
  }

  .pl-page {
    gap: 10px;
  }

  .pl-hero {
    gap: 12px;
    padding: 12px;
  }

  .pl-cover {
    width: 64px;
    height: 64px;
    border-radius: 10px;
  }

  .pl-name {
    font-size: 16px;
  }

  /* 窄屏：操作按钮整行铺开，按压目标更大 */
  .pl-actions {
    width: 100%;
  }

  .pl-quality {
    flex: 1;
    width: auto;
  }
}

/* ---------- 音乐页头部（身份 + 主切换 + 搜索 + 线路/账号） ---------- */
.music-hero {
  position: relative;
  margin-bottom: 20px;
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  background-color: var(--el-bg-color);
  background-image: radial-gradient(
    120% 150% at 0% 0%,
    color-mix(in srgb, var(--el-color-primary) 10%, transparent),
    transparent 62%
  );
  box-shadow: var(--el-box-shadow-light);
}

.hero-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.hero-identity {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.hero-icon {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
}

/* 头部图标直接用首页音乐卡片的那张 logo，两处保持一致 */
.hero-logo {
  width: 40px;
  height: 40px;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.28));
}

.hero-text {
  min-width: 0;
}

.hero-title {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.35;
  color: var(--el-text-color-primary);
}

.hero-sub {
  margin: 3px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.hero-tabs {
  flex-shrink: 0;
}

.hero-bar {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--el-border-color-light);
}

.search-box {
  min-width: 0;
}

.header-right-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.api-status-wrapper {
  display: flex;
  align-items: center;
}

/* ---------- 线路选择器：只暴露「路线 N」，不显示上游地址 ---------- */
.line-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  background-color: var(--el-fill-color-lighter);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-regular);
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease, background-color 0.16s ease;
}

.line-chip:hover {
  color: var(--el-text-color-primary);
  border-color: var(--el-border-color);
  background-color: var(--el-fill-color-light);
}

.line-dot {
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  border-radius: 50%;
  background-color: var(--el-color-success);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-success) 18%, transparent);
}

.line-name {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.line-latency {
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.line-caret {
  color: var(--el-text-color-placeholder);
}

.line-chip.is-checking {
  cursor: default;
  color: var(--el-text-color-secondary);
}

.line-chip.is-offline {
  cursor: default;
}

.line-chip.is-offline .line-dot {
  background-color: var(--el-color-danger);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--el-color-danger) 18%, transparent);
}

/* 下拉里的每一项：左边线路名，右边延迟 */
.line-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-width: 116px;
}

@media (max-width: 768px) {
  .music-hero {
    padding: 15px;
    border-radius: 14px;
  }

  /* 窄屏：搜索独占一行，线路和账号在下面一行 */
  .hero-bar {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      'search search'
      'api actions';
    gap: 10px;
  }

  .hero-bar .search-box {
    grid-area: search;
  }

  .hero-bar .api-status-wrapper {
    grid-area: api;
  }

  .hero-bar .header-right-actions {
    grid-area: actions;
  }
}

/* Mobile specific adjustments */
@media (max-width: 768px) {
  .playlist-grid.mobile-scroll {
    display: flex !important;
    overflow-x: auto;
    gap: 12px;
    padding: 10px 0;
    grid-template-columns: none; /* Reset grid */
    scrollbar-width: none;
    -ms-overflow-style: none;
    scroll-snap-type: x mandatory;
  }
  .playlist-grid.mobile-scroll::-webkit-scrollbar {
    display: none;
  }
  
  .playlist-grid.mobile-scroll .playlist-card {
    flex: 0 0 120px; /* Slightly smaller on mobile */
    width: 120px;
    margin-right: 0;
    scroll-snap-align: start;
  }
  
  .rank-grid {
    display: flex !important;
    overflow-x: auto;
    gap: 12px;
    padding: 10px 0;
    grid-template-columns: none;
    scrollbar-width: none;
    -ms-overflow-style: none;
    scroll-snap-type: x mandatory;
  }
  .rank-grid::-webkit-scrollbar {
    display: none;
  }
  
  .rank-card {
    flex: 0 0 300px;
    width: 300px;
    padding: 12px;
    flex-direction: row;
    gap: 12px;
    background: var(--el-bg-color);
    box-shadow: none;
    align-items: center;
    position: relative;
    scroll-snap-align: start;
  }


  .rank-cover-wrapper {
    width: 80px;
    height: 80px;
  }
  
  .rank-cover {
    width: 80px;
    height: 80px;
    border-radius: 8px;
  }
  
  /* Show rank songs on mobile */
  .rank-songs {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    font-size: 12px;
    overflow: hidden;
  }
  
  .rank-song-row {
    font-size: 12px;
  }

  /* Hide the extra name we added for cover-only mode */
  .rank-card .playlist-name {
    display: none;
  }

  .personalized-card-v2 {
    min-height: 116px;
    padding: 13px;
    gap: 8px;
  }
  .card-icon-wrapper {
    margin-right: 0;
    width: 42px;
    height: 42px;
  }
  .daily-icon { font-size: 26px !important; }
  .card-title-v2 {
    font-size: 13.5px;
  }
  .card-desc-v2 {
    font-size: 11px;
  }
  .card-arrow {
    top: 10px;
    right: 10px;
    width: 22px;
    height: 22px;
  }
  .fm-content {
    padding: 12px;
    gap: 12px;
  }
  .fm-cover-wrapper {
    width: 84px;
    height: 84px;
  }
  .fm-title {
    font-size: 16px;
  }
  .song-name-row {
    flex-wrap: nowrap;
  }
  .song-name {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .song-artist {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

/* Page Transitions */
.slide-left-enter-active,
.slide-left-leave-active,
.slide-right-enter-active,
.slide-right-leave-active,
.fade-enter-active,
.fade-leave-active {
  transition: all 0.3s ease;
}

.slide-left-enter-from {
  opacity: 0;
  transform: translateX(30px);
}
.slide-left-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}

.slide-right-enter-from {
  opacity: 0;
  transform: translateX(-30px);
}
.slide-right-leave-to {
  opacity: 0;
  transform: translateX(30px);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

/* Song Row Styles */
.song-row-content {
  display: flex;
  align-items: center;
  gap: 12px;
}
.song-row-cover {
  width: 40px;
  height: 40px;
  border-radius: 4px;
  flex-shrink: 0;
}
.song-row-cover-placeholder {
  width: 100%;
  height: 100%;
  background-color: var(--el-fill-color-light);
  border-radius: 4px;
}
.song-row-info {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  flex: 1;
}
.song-row-name {
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  margin-bottom: 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--el-text-color-primary);
}
.song-row-artist {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.song-row-duration {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-left: auto;
  padding-left: 8px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
</style>
