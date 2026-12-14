<template>
  <div class="not-found">
    <el-result
      icon="warning"
      title="404"
      sub-title="您访问的页面不存在"
    >
      <template #extra>
        <div class="not-found-actions">
          <el-button type="primary" @click="$router.push('/')">返回首页</el-button>
          <el-button plain @click="$router.back()">返回上一页</el-button>
        </div>
      </template>
    </el-result>
  </div>
</template>

<style scoped>
.not-found {
  display: flex;
  justify-content: center;
  align-items: center;
  /*
   * 外壳已有 60px 顶栏 + 底部播放条留白：这里用 calc 而不是 100vh，
   * 否则页面总高会超过视口，多出一段纵向滚动。
   */
  min-height: calc(100vh - 160px);
  background-color: transparent;
}

.not-found-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}

.not-found-actions .el-button + .el-button {
  margin-left: 0;
}
</style>
