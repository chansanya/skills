<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudDownload,
  FolderSync,
  Github,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-vue-next'
import {
  api,
  type RepositoryAnalysisResult,
  type RepositoryInstallResult,
} from '../api'

const emit = defineEmits<{ close: []; synced: [installedNames: string[]] }>()

const DEFAULT_REPO = 'chansanya/skills'

const repo = ref(DEFAULT_REPO)
const loading = ref(false)
const syncing = ref(false)
const error = ref('')
const analysis = ref<RepositoryAnalysisResult | null>(null)
const selectedSkillIds = ref<string[]>([])
const overwrite = ref(true)
const preserveName = ref(true)
const filterTab = ref<'all' | 'new' | 'existing'>('all')
const searchQuery = ref('')
const syncResults = ref<RepositoryInstallResult[] | null>(null)

const importableSkills = computed(() =>
  analysis.value?.skills.filter((item) => item.status !== 'invalid') ?? [],
)

const newSkills = computed(() =>
  importableSkills.value.filter((item) => !item.existsLocally),
)

const existingSkills = computed(() =>
  importableSkills.value.filter((item) => item.existsLocally),
)

const filteredSkills = computed(() => {
  let list = importableSkills.value
  if (filterTab.value === 'new') {
    list = newSkills.value
  } else if (filterTab.value === 'existing') {
    list = existingSkills.value
  }

  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return list
  return list.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.originalName.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q),
  )
})

const selectedCount = computed(() => selectedSkillIds.value.length)
const totalCount = computed(() => importableSkills.value.length)

async function fetchRepo() {
  loading.value = true
  error.value = ''
  syncResults.value = null
  try {
    const defaultRepo = await api.getOfficialRepository().catch(() => DEFAULT_REPO)
    repo.value = defaultRepo || DEFAULT_REPO
    const res = await api.analyzeRepository(repo.value)
    analysis.value = res
    // 默认全选所有可导入的技能
    selectedSkillIds.value = res.skills
      .filter((s) => s.status !== 'invalid')
      .map((s) => s.id)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

function selectAll() {
  selectedSkillIds.value = importableSkills.value.map((s) => s.id)
}

function selectOnlyNew() {
  selectedSkillIds.value = newSkills.value.map((s) => s.id)
}

function clearAll() {
  selectedSkillIds.value = []
}

function toggleSkill(id: string) {
  if (selectedSkillIds.value.includes(id)) {
    selectedSkillIds.value = selectedSkillIds.value.filter((x) => x !== id)
  } else {
    selectedSkillIds.value.push(id)
  }
}

async function handleSync() {
  if (!analysis.value || !selectedSkillIds.value.length || syncing.value) return
  syncing.value = true
  error.value = ''
  try {
    const res = await api.installRepositorySkills({
      inspectId: analysis.value.inspectId,
      skills: selectedSkillIds.value,
      overwrite: overwrite.value,
      metadataMode: preserveName.value ? 'preserve' : 'normalize',
    })
    syncResults.value = res
    const installed = res.filter((r) => r.status === 'installed' || r.status === 'replaced').map((r) => r.name)
    emit('synced', installed)
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    syncing.value = false
  }
}

function close() {
  emit('close')
}

onMounted(fetchRepo)
</script>

<template>
  <div class="modal-backdrop" @click.self="close">
    <div class="modal-card">
      <div class="modal-head">
        <div class="modal-title">
          <CloudDownload :size="18" class="icon-accent" />
          <span>同步官方技能库</span>
          <span class="badge badge-repo mono"><Github :size="12" />{{ repo }}</span>
        </div>
        <button type="button" class="btn-icon" :disabled="loading || syncing" aria-label="关闭" @click="close">
          <X :size="16" />
        </button>
      </div>

      <div class="modal-body">
        <!-- 顶部信息栏 -->
        <div class="official-banner">
          <div class="banner-text">
            <strong>官方最新技能库 (GitHub: {{ repo }})</strong>
            <p class="muted">
              免部署云端后端，本地直连 GitHub 极速获取最新官方技能与更新（支持无 Git 环境直接下载）。
            </p>
          </div>
          <button
            type="button"
            class="btn btn-sm"
            :disabled="loading || syncing"
            title="重新获取最新仓库数据"
            @click="fetchRepo"
          >
            <RefreshCw :size="13" :class="{ spin: loading }" />
            刷新
          </button>
        </div>

        <!-- 错误提示 -->
        <div v-if="error" class="error-box">
          <AlertTriangle :size="16" class="error-icon" />
          <div class="error-msg">
            <span>{{ error }}</span>
            <button type="button" class="btn btn-sm btn-ghost" @click="fetchRepo">重试</button>
          </div>
        </div>

        <!-- 加载中 -->
        <div v-if="loading" class="loading-state">
          <Loader2 :size="28" class="spin icon-accent" />
          <p>正在分析 GitHub 官方技能仓库与本地差异…</p>
        </div>

        <!-- 同步完成结果展示 -->
        <div v-else-if="syncResults" class="result-panel">
          <div class="result-header">
            <CheckCircle2 :size="32" class="ok" />
            <div>
              <h3>官方技能同步完成！</h3>
              <p class="muted">
                共同步 {{ syncResults.filter(r => r.status !== 'error').length }} 个技能至本地技能库。
              </p>
            </div>
          </div>
          <ul class="result-list">
            <li v-for="res in syncResults" :key="res.name" class="result-item">
              <span class="mono">{{ res.name }}</span>
              <span
                class="badge"
                :class="res.status === 'installed' ? 'badge-ok' : (res.status === 'replaced' ? 'badge-info' : 'badge-err')"
              >
                {{ res.status === 'installed' ? '全新安装' : (res.status === 'replaced' ? '覆盖更新' : '失败') }}
              </span>
            </li>
          </ul>
          <div class="next-step-hint">
            <FolderSync :size="16" class="icon-accent" />
            <span>提示：最新技能已保存至本地，您可以点击顶栏的「同步到 Agent」将新技能一键分发到各个 AI 工具中。</span>
          </div>
        </div>

        <!-- 正常分析完成展示列表 -->
        <div v-else-if="analysis" class="analysis-panel">
          <!-- 统计与过滤 -->
          <div class="stat-tabs-row">
            <div class="tabs-group">
              <button
                type="button"
                class="filter-tab-btn"
                :class="{ active: filterTab === 'all' }"
                @click="filterTab = 'all'"
              >
                全部 ({{ totalCount }})
              </button>
              <button
                type="button"
                class="filter-tab-btn"
                :class="{ active: filterTab === 'new' }"
                @click="filterTab = 'new'"
              >
                🆕 全新 ({{ newSkills.length }})
              </button>
              <button
                type="button"
                class="filter-tab-btn"
                :class="{ active: filterTab === 'existing' }"
                @click="filterTab = 'existing'"
              >
                🔄 已存在 ({{ existingSkills.length }})
              </button>
            </div>

            <div class="search-box">
              <Search :size="13" class="muted" />
              <input v-model="searchQuery" placeholder="搜索技能…" />
            </div>
          </div>

          <!-- 快捷勾选操作 -->
          <div class="quick-select-row">
            <div class="quick-left">
              <span>已勾选 <strong>{{ selectedCount }}</strong> / {{ totalCount }} 个</span>
            </div>
            <div class="quick-actions">
              <button type="button" class="link-btn" :disabled="syncing" @click="selectAll">全选</button>
              <span class="sep">|</span>
              <button type="button" class="link-btn" :disabled="syncing || !newSkills.length" @click="selectOnlyNew">
                全选新技能
              </button>
              <span class="sep">|</span>
              <button type="button" class="link-btn" :disabled="syncing" @click="clearAll">清空</button>
            </div>
          </div>

          <!-- 技能卡片列表 -->
          <div class="skills-scroll-list">
            <label
              v-for="item in filteredSkills"
              :key="item.id"
              class="skill-card-item"
              :class="{ selected: selectedSkillIds.includes(item.id) }"
            >
              <input
                type="checkbox"
                :checked="selectedSkillIds.includes(item.id)"
                :disabled="syncing"
                @change="toggleSkill(item.id)"
              />
              <div class="card-main">
                <div class="card-title-line">
                  <strong class="mono">{{ item.originalName }}</strong>
                  <span v-if="!item.existsLocally" class="badge badge-ok">🆕 未安装</span>
                  <span v-else class="badge badge-warn">🔄 已存在</span>
                  <span class="badge badge-dim">{{ item.files.length }} 文件</span>
                </div>
                <p class="card-desc">{{ item.description }}</p>
              </div>
            </label>
          </div>

          <!-- 选项 -->
          <div class="sync-options-row">
            <label class="check-label">
              <input v-model="overwrite" type="checkbox" :disabled="syncing" />
              <span>覆盖本地已存在的同名技能</span>
            </label>
            <label class="check-label">
              <input v-model="preserveName" type="checkbox" :disabled="syncing" />
              <span>保留原始目录名称（推荐）</span>
            </label>
          </div>
        </div>
      </div>

      <div class="modal-foot">
        <template v-if="syncResults">
          <button type="button" class="btn btn-primary" @click="close">
            <Check :size="15" />完成
          </button>
        </template>
        <template v-else>
          <button type="button" class="btn" :disabled="syncing" @click="close">取消</button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="loading || syncing || selectedCount === 0"
            @click="handleSync"
          >
            <Loader2 v-if="syncing" :size="15" class="spin" />
            <CloudDownload v-else :size="15" />
            一键同步到本地 ({{ selectedCount }})
          </button>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 16px;
}
.modal-card {
  width: 100%;
  max-width: 680px;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  max-height: 85vh;
  overflow: hidden;
}
.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-2);
}
.modal-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
  font-size: 15px;
}
.icon-accent { color: var(--accent, #58a6ff); }
.badge-repo {
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid var(--border);
  color: var(--muted);
}
.btn-icon {
  background: transparent;
  border: 0;
  color: var(--muted);
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.btn-icon:hover { color: var(--fg); background: rgba(255, 255, 255, 0.08); }

.modal-body {
  padding: 16px 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  flex: 1;
}

.official-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: rgba(88, 166, 255, 0.08);
  border: 1px solid rgba(88, 166, 255, 0.25);
}
.banner-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.banner-text strong { font-size: 13px; color: var(--fg); }
.banner-text p { font-size: 12px; margin: 0; line-height: 1.4; }

.error-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 6px;
  background: rgba(248, 81, 73, 0.1);
  border: 1px solid rgba(248, 81, 73, 0.3);
  color: #f85149;
  font-size: 13px;
}
.error-msg { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex: 1; }

.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 48px 16px;
  color: var(--muted);
  font-size: 13px;
}

.analysis-panel { display: flex; flex-direction: column; gap: 10px; }

.stat-tabs-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.tabs-group {
  display: inline-flex;
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.15);
}
.filter-tab-btn {
  background: transparent;
  border: 0;
  padding: 4px 10px;
  font-size: 12px;
  color: var(--muted);
  cursor: pointer;
  transition: all 0.15s;
}
.filter-tab-btn:hover { color: var(--fg); background: rgba(255, 255, 255, 0.04); }
.filter-tab-btn.active {
  background: rgba(88, 166, 255, 0.15);
  color: var(--accent, #58a6ff);
  font-weight: 500;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-2);
  min-width: 140px;
}
.search-box input {
  background: transparent;
  border: 0;
  outline: none;
  color: var(--fg);
  font-size: 12px;
  width: 110px;
}

.quick-select-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
}
.quick-actions { display: flex; align-items: center; gap: 6px; }
.sep { color: var(--border); font-size: 10px; }
.link-btn {
  background: none;
  border: 0;
  color: var(--accent, #58a6ff);
  cursor: pointer;
  font-size: 12px;
  padding: 0;
}
.link-btn:hover { text-decoration: underline; }

.skills-scroll-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 280px;
  overflow-y: auto;
  padding-right: 2px;
}
.skill-card-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 8px 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.02);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}
.skill-card-item:hover { background: var(--panel-2); border-color: rgba(255, 255, 255, 0.12); }
.skill-card-item.selected {
  border-color: rgba(88, 166, 255, 0.45);
  background: rgba(88, 166, 255, 0.06);
}
.skill-card-item input { margin-top: 3px; }

.card-main { display: flex; flex-direction: column; gap: 3px; min-width: 0; flex: 1; }
.card-title-line { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.card-title-line strong { font-size: 13px; color: var(--fg); }
.card-desc {
  font-size: 11px;
  color: var(--muted);
  margin: 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.35;
}

.sync-options-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-top: 8px;
  border-top: 1px dashed var(--border);
  font-size: 12px;
  color: var(--muted);
}
.check-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.result-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.result-header {
  display: flex;
  align-items: center;
  gap: 14px;
}
.result-header h3 { margin: 0 0 4px; font-size: 16px; color: var(--fg); }
.result-header p { margin: 0; font-size: 12px; }
.result-list {
  list-style: none;
  margin: 0;
  padding: 8px 12px;
  background: var(--panel-2);
  border: 1px solid var(--border);
  border-radius: 6px;
  max-height: 180px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.result-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}
.next-step-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: rgba(88, 166, 255, 0.08);
  border: 1px solid rgba(88, 166, 255, 0.2);
  border-radius: 6px;
  font-size: 12px;
  color: var(--accent, #58a6ff);
}

.badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 500;
  white-space: nowrap;
}
.badge-ok { background: rgba(63, 185, 80, 0.15); color: #3fb950; }
.badge-warn { background: rgba(210, 153, 34, 0.15); color: #d29922; }
.badge-info { background: rgba(88, 166, 255, 0.15); color: var(--accent, #58a6ff); }
.badge-err { background: rgba(248, 81, 73, 0.15); color: #f85149; }
.badge-dim { background: rgba(255, 255, 255, 0.06); color: var(--muted); }
.ok { color: #3fb950; }

.modal-foot {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  background: var(--panel-2);
}

.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
</style>
