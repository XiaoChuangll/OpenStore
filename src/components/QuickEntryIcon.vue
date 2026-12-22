<template>
  <el-icon><component :is="iconComponent" /></el-icon>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue';
import {
  Collection,
  Grid,
  InfoFilled,
  Link,
  Refresh,
  Sunny,
  Trophy,
  Watch,
} from '@element-plus/icons-vue';
import BugIcon from './BugIcon.vue';

const props = defineProps<{ name?: string }>();

const ICONS: Record<string, Component> = {
  link: Link,
  grid: Grid,
  watch: Watch,
  updates: Refresh,
  daily: Sunny,
  invite: BugIcon,
  topics: Collection,
  rank: Trophy,
  about: InfoFilled,
};

const iconComponent = computed(() => ICONS[props.name || 'link'] || Link);
</script>
