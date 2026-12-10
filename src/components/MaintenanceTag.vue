<template>
  <el-tag v-if="isMaintenance" type="warning" size="small" effect="light" class="maintenance-tag">
    维护中
  </el-tag>
</template>

<script setup lang="ts">
import { isMaintenance } from '../services/upstream-status';
</script>

<style scoped>
.maintenance-tag {
  flex: none;
  vertical-align: middle;
}
</style>
