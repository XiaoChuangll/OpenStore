<template>
  <div class="admin-view">
    <AdminPageHeader :embedded="embedded" title="环境变量管理 (.env)" />

    <div class="toolbar">
      <el-button type="primary" size="small" @click="openChangePwd">修改管理员密码</el-button>
    </div>

    <AdminSection
      v-for="(list, cat) in envMap"
      :key="String(cat)"
      :title="labels[String(cat)] || String(cat)"
      variant="plain"
    >
      <template #meta>
        <span class="section-count">共 {{ list.length }} 项</span>
      </template>
      <el-table :data="list" @row-click="selectItem">
        <!-- 手机上表格横向滚动：这两列给 min-width，Value 别被挤成一条竖着的字 -->
        <el-table-column prop="key" label="Key" min-width="120" show-overflow-tooltip />
        <!-- 值与其行尾注释分两行展示 -->
        <el-table-column label="Value" min-width="240">
          <template #default="{ row }">
            <div class="env-value-cell">
              <span
                class="env-value-text"
                :class="{ 'is-empty': !row.secure && row.value === '' }"
                :title="row.secure ? '已加密存储' : row.value"
              >{{ row.secure ? '••••••' : (row.value === '' ? '(空)' : row.value) }}</span>
              <span v-if="row.comment" class="env-comment" :title="row.comment">{{ row.comment }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" min-width="160" align="right">
          <template #default="{ row }">
            <div class="action-cell">
              <el-button size="small" type="primary" @click.stop="editItem(row)">编辑</el-button>
              <el-button size="small" type="primary" plain @click.stop="openHistory(row)">历史</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </AdminSection>

    <el-dialog v-model="showPwdDialog" title="修改管理员密码" :fullscreen="isMobile" :width="isMobile ? '100%' : '560px'">
      <el-form label-position="top">
        <el-form-item label="旧密码"><el-input v-model="oldPwd" type="password" show-password /></el-form-item>
        <el-form-item label="新密码"><el-input v-model="newPwd" type="password" show-password /></el-form-item>
        <el-alert type="info" title="需包含大小写字母、数字与特殊字符，长度≥8" show-icon class="pwd-alert" />
      </el-form>
      <template #footer>
        <el-button @click="showPwdDialog=false">取消</el-button>
        <el-button type="primary" :loading="pwdLoading" @click="submitChangePwd">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showDialog" title="编辑变量" :width="isMobile ? '100%' : '560px'" :fullscreen="isMobile">
      <el-form label-position="top" :model="form">
        <el-form-item label="Key"><el-input v-model="form.key" /></el-form-item>
        <el-form-item label="值">
          <el-input v-model="form.value" />
          <!-- 原行的注释作为提示展示，不随值提交 -->
          <div v-if="form.comment" class="form-comment-hint">
            <span class="form-comment-label">说明</span>
            <span class="form-comment-text">{{ form.comment }}</span>
          </div>
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="form.category" style="width: 200px">
            <el-option label="数据库" value="database" />
            <el-option label="缓存" value="cache" />
            <el-option label="第三方API" value="api" />
            <el-option label="其他" value="other" />
          </el-select>
        </el-form-item>
        <el-form-item label="加密存储">
          <el-switch v-model="form.secure" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showDialog=false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="showHistory" title="修改历史" :width="isMobile ? '100%' : '560px'" :fullscreen="isMobile">
      <el-table :data="history">
        <el-table-column prop="id" label="ID" min-width="72" />
        <el-table-column prop="updated_at" label="时间" min-width="140" />
        <el-table-column label="操作" min-width="140">
          <template #default="{ row }">
            <div class="action-cell">
              <el-button size="small" type="primary" plain @click="rollback(row.id)">回滚到此版本</el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="showHistory=false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import AdminPageHeader from '../../components/admin/AdminPageHeader.vue';
import AdminSection from '../../components/admin/AdminSection.vue';
import { ref, onMounted } from 'vue';
import { getEnvMap, setEnv, getEnvHistory, rollbackEnvByHistoryId, type EnvItem, changeAdminPassword } from '../../services/admin';
import { validatePasswordComplexity } from '../../utils/password';
import { ElMessage } from 'element-plus';

const props = defineProps<{ embedded?: boolean }>();
const embedded = props.embedded === true;

const envMap = ref<Record<string, EnvItem[]>>({});
const labels: Record<string, string> = { database: '数据库', cache: '缓存', api: '第三方API', other: '其他' };

const showDialog = ref(false);
/** 编辑变量弹窗的保存锁 */
const saving = ref(false);
const form = ref<{ key: string; value: string; comment: string; category: string; secure: boolean }>({
  key: '',
  value: '',
  comment: '',
  category: 'other',
  secure: true
});

const showHistory = ref(false);
const history = ref<Array<{ id: number; key: string; updated_at: string }>>([]);

const fetchMap = async () => { envMap.value = await getEnvMap(); };
onMounted(fetchMap);

const selectItem = (row: EnvItem) => { editItem(row); };
const editItem = (row: EnvItem) => {
  form.value = {
    key: row.key,
    value: row.secure ? '' : row.value,
    // comment 仅用于展示，不参与提交
    comment: row.comment || '',
    category: guessCategory(row.key),
    secure: row.secure
  };
  showDialog.value = true;
};
const guessCategory = (key: string) => {
  if (/^(DB_|DATABASE_)/.test(key)) return 'database'; if (/^(REDIS_|CACHE_)/.test(key)) return 'cache'; if (/^(VUE_APP_|API_|THIRD_|SERVICE_)/.test(key)) return 'api'; return 'other';
};
const save = async () => {
  if (!form.value.key || saving.value) return;
  saving.value = true;
  try {
    await setEnv(buildPayload());
    showDialog.value = false;
    fetchMap();
  } finally {
    saving.value = false;
  }
};

const openHistory = async (row: EnvItem) => {
  const items = await getEnvHistory(row.key);
  history.value = items.map(i => ({ id: i.id, key: i.key, updated_at: i.updated_at }));
  showHistory.value = true;
};

// 修改管理员密码
const showPwdDialog = ref(false);
const oldPwd = ref('');
const newPwd = ref('');
const pwdLoading = ref(false);
const isMobile = ref(window.innerWidth <= 768);
window.addEventListener('resize', () => { isMobile.value = window.innerWidth <= 768; });
const openChangePwd = () => { showPwdDialog.value = true; oldPwd.value=''; newPwd.value=''; };
const submitChangePwd = async () => {
  if (!oldPwd.value || !newPwd.value) { ElMessage.error('请输入旧密码与新密码'); return; }
  pwdLoading.value = true;
  try {
    if (!validatePasswordComplexity(newPwd.value)) { ElMessage.error('新密码需包含大小写字母、数字、特殊字符且不少于8位'); pwdLoading.value = false; return; }
    await changeAdminPassword({ old_password: oldPwd.value, new_password: newPwd.value });
    showPwdDialog.value = false;
    ElMessage.success('管理员密码修改成功');
    await setEnv({ key: 'ADMIN_PASSWORD', value: newPwd.value, category: 'other', secure: false });
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.error || '修改失败');
  } finally {
    pwdLoading.value = false;
  }
};
const rollback = async (id: number) => {
  await rollbackEnvByHistoryId(id);
  showHistory.value = false;
  fetchMap();
};

/** 仅提交服务端使用的字段（comment 只用于展示） */
const buildPayload = () => ({
  key: form.value.key,
  value: form.value.value,
  category: form.value.category,
  secure: form.value.secure
});

</script>

<style scoped>
.mb-4 { margin-bottom: 20px; }
.pwd-alert { margin-top: 4px; }
.toolbar { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.section-count { font-size: 12px; color: var(--el-text-color-secondary); }
.card-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }

/* 值与注释分两行：值等宽显示更易读，注释用弱化色区分 */
.env-value-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.env-value-text {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: var(--el-text-color-primary);
  word-break: break-all;
}

.env-value-text.is-empty {
  font-family: inherit;
  color: var(--el-text-color-placeholder);
}

.env-comment {
  font-size: 12px;
  line-height: 1.4;
  color: var(--el-text-color-secondary);
  word-break: break-word;
}

/* 编辑弹窗里的注释提示 */
.form-comment-hint {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 6px;
  padding: 6px 10px;
  border-radius: 6px;
  background-color: var(--el-fill-color-light);
  font-size: 12px;
  line-height: 1.5;
}

.form-comment-label {
  flex: 0 0 auto;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: var(--el-color-info-light-8);
  color: var(--el-color-info);
}

.form-comment-text {
  color: var(--el-text-color-secondary);
  word-break: break-word;
}
</style>
