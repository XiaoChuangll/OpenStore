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
  gap: 20px;
  padding: 22px;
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
  margin: 8px 0 6px;
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
}

.hero-copy p {
  margin: 0;
  max-width: 560px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.hero-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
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
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--el-border-color-light);
}

.hero-filters :slotted(.filter-group) {
  display: flex;
  align-items: center;
  gap: 8px;
}

.hero-filters :slotted(.filter-label) {
  white-space: nowrap;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 900px) {
  .rank-hero {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .rank-hero {
    gap: 14px;
    padding: 16px;
    border-radius: 16px;
  }

  .hero-copy h1 {
    font-size: 19px;
  }

  .hero-highlights {
    gap: 6px;
  }

  .hero-highlights :slotted(.highlight) {
    padding: 9px;
  }

  .hero-highlights :slotted(.highlight strong) {
    font-size: 12.5px;
  }

  .hero-filters {
    align-items: flex-start;
    gap: 10px 14px;
  }
}
</style>
