<template>
  <section class="rank-hero">
    <div class="hero-copy">
      <span class="hero-eyebrow">
        <el-icon :size="14"><component :is="icon" /></el-icon>
        {{ eyebrow }}
      </span>
      <h1>{{ title }}</h1>
      <p>{{ description }}</p>
    </div>

    <div class="hero-highlights">
      <slot name="highlights" />
    </div>

    <div v-if="$slots.default" class="hero-filters">
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
defineProps<{
  icon: any;
  eyebrow: string;
  title: string;
  description: string;
}>();
</script>

<style scoped>
.rank-hero {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  grid-template-rows: 100px 80px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
  column-gap: 20px;
  row-gap: 16px;
  align-items: stretch;
  padding: 22px;
  box-sizing: border-box;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 18px;
  background:
    radial-gradient(
      circle at 0% 0%,
      color-mix(in srgb, var(--el-color-success) 13%, transparent),
      transparent 42%
    ),
    radial-gradient(
      circle at 100% 0%,
      color-mix(in srgb, var(--el-color-primary) 11%, transparent),
      transparent 46%
    ),
    var(--el-bg-color);
  box-shadow: var(--el-box-shadow-light);
}

.hero-copy {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.hero-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-color-success);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.hero-copy h1 {
  margin: 6px 0 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 22px;
  line-height: 1.3;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
}

.hero-copy p {
  margin: 0;
  max-width: 560px;
  display: -webkit-box;
  overflow: hidden;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.hero-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
  min-height: 0;
  align-self: stretch;
}

.hero-highlights :slotted(.highlight) {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  background: color-mix(in srgb, var(--el-fill-color-lighter) 88%, transparent);
}

.hero-highlights :slotted(.highlight > span) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 10.5px;
  color: var(--el-text-color-secondary);
}

.hero-highlights :slotted(.highlight strong) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 650;
  color: var(--el-text-color-primary);
}

.hero-highlights :slotted(.highlight strong small) {
  font-size: 10.5px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.hero-filters {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-auto-rows: 28px;
  align-content: start;
  gap: 8px 14px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 0;
  padding-top: 14px;
  box-sizing: border-box;
  border-top: 1px dashed var(--el-border-color-light);
}

.hero-filters :slotted(.filter-group) {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-width: 0;
  height: 28px;
}

.hero-filters :slotted(.filter-label) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 900px) {
  .rank-hero {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 96px 60px 116px;
    gap: 14px 0;
    padding: 20px;
  }

  .hero-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px;
  }

  .hero-highlights :slotted(.highlight) {
    gap: 4px;
    padding: 10px;
  }
}

@media (max-width: 640px) {
  .rank-hero {
    grid-template-rows: 112px 58px 160px;
    gap: 12px 0;
    padding: 16px;
    border-radius: 16px;
  }

  .hero-copy h1 {
    display: -webkit-box;
    margin: 5px 0 3px;
    font-size: 19px;
    white-space: normal;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .hero-copy p {
    font-size: 12.5px;
    line-height: 1.45;
  }

  .hero-highlights {
    gap: 6px;
  }

  .hero-highlights :slotted(.highlight) {
    gap: 4px;
    padding: 9px;
  }

  .hero-highlights :slotted(.highlight strong) {
    font-size: 12.5px;
  }

  .hero-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-auto-rows: 44px;
    gap: 6px 8px;
    padding-top: 10px;
  }

  .hero-filters :slotted(.filter-group) {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    height: 44px;
  }

  .hero-filters :slotted(.filter-group.is-wide) {
    grid-column: 1 / -1;
  }

  .hero-filters :slotted(.filter-label) {
    font-size: 10.5px;
    line-height: 1.2;
  }
}
</style>
