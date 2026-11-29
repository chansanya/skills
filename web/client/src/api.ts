export interface FileNode {
  name: string
  path: string
  type: 'file' | 'dir'
  size?: number
  children?: FileNode[]
}

export interface SkillSummary {
  name: string
  dir: string
  description: string
  files: string[]
}

export interface RecommendedSkill {
  name: string
  query?: string
  source?: string
  description?: string
}

export interface FavoriteSkill {
  name: string
  source: string
  slug: string
  installs?: number
  description?: string
  addedAt?: string
}

export interface SkillSearchResult {
  name: string
  slug: string
  source: string
  installs: number
}

export interface RepositorySkillCandidate {
  id: string
  name: string
  originalName: string
  path: string
  description: string
  files: string[]
  existsLocally: boolean
  preserveExistsLocally: boolean
  status: 'standard' | 'compatible' | 'invalid'
  issues: string[]
  canPreserve: boolean
}

export interface RepositoryAnalysisResult {
  inspectId: string
  repo: string
  skills: RepositorySkillCandidate[]
}

export interface RepositoryInstallResult {
  name: string
  status: 'installed' | 'replaced' | 'error'
  message?: string
}

export interface SkillDetail extends SkillSummary {
  content: string
  body: string
  frontmatter: Record<string, unknown>
  tree: FileNode[]
}

export interface SkillFileContent {
  path: string
  size: number
  binary: boolean
  tooLarge: boolean
  content: string | null
}

export interface ImportResult {
  name: string
  dir: string
  replaced: boolean
}

export interface InspectResult {
  inspectId: string
  name: string
  description: string
  repo: string
  files: string[]
  existsLocally: boolean
}

export type SyncMode = 'copy' | 'symlink'

export interface MagpieJunction {
  agentKey: string
  linkPath: string
  targetPath: string
  skillName: string
}

export interface MagpieStatus {
  detected: boolean
  libraryPath: string | null
  displayPath: string | null
  managedSkills: string[]
  version: string | null
  gatewayOnline: boolean
  junctions: MagpieJunction[]
  cliAvailable: boolean
  activeDistributionTargets?: string[]
}

export interface MigratableSkill {
  agentKey: string
  agentLabel: string
  skillName: string
  path: string
  displayPath: string
  existsInMagpieLibrary: boolean
}

export interface AgentTarget {
  id: string
  label: string
  env: 'wsl' | 'host'
  envLabel: string
  path: string
  displayPath: string
  parentExists: boolean
  exists: boolean
  isCrossEnv: boolean
  isMagpieLibrary?: boolean
  magpieManaged?: boolean
}

export interface SkillSyncResult {
  skill: string
  status: 'synced' | 'skipped' | 'error'
  message?: string
}

export interface TargetSyncResult {
  id: string
  label: string
  env: 'wsl' | 'host'
  path: string
  displayPath: string
  error?: string
  skills: SkillSyncResult[]
  magpieDistribution?: string
}

export interface InstallPayload {
  source: string
  skill?: string
  overwrite: boolean
}

export interface InstallHandlers {
  onLog: (line: string) => void
  onDone: (result: { name: string; dir: string }) => void
  onError: (message: string) => void
}

const getApiBase = (): string => {
  if (typeof window === 'undefined') return ''
  const { hostname, port, protocol } = window.location
  if (protocol === 'tauri:' || hostname === 'tauri.localhost' || (port && port !== '5173' && port !== '3001')) {
    return 'http://127.0.0.1:3001'
  }
  return ''
}

const API_BASE = getApiBase()

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const fullUrl = url.startsWith('/') ? `${API_BASE}${url}` : url
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData
  const res = await fetch(fullUrl, {
    ...init,
    headers: isFormData ? init?.headers : { 'Content-Type': 'application/json', ...init?.headers },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `请求失败：${res.status}`)
  return data as T
}

export const api = {
  listSkills: () => request<{ skills: SkillSummary[] }>('/api/skills').then((r) => r.skills),
  getSkill: (name: string) => request<SkillDetail>(`/api/skills/${encodeURIComponent(name)}`),
  getSkillFile: (name: string, filePath: string) =>
    request<SkillFileContent>(`/api/skills/${encodeURIComponent(name)}/file?path=${encodeURIComponent(filePath)}`),
  saveSkillFile: (name: string, filePath: string, content: string, original: string) =>
    request<{ ok: boolean }>(`/api/skills/${encodeURIComponent(name)}/file?path=${encodeURIComponent(filePath)}`, {
      method: 'PUT',
      body: JSON.stringify({ content, original }),
    }),
  getRecommendedSkills: () =>
    request<{ skills: RecommendedSkill[] }>('/api/skills/recommended').then((r) => r.skills),
  getFavorites: () =>
    request<{ favorites: FavoriteSkill[] }>('/api/skills/favorites').then((r) => r.favorites),
  addFavorite: (skill: FavoriteSkill) =>
    request<{ favorites: FavoriteSkill[] }>('/api/skills/favorites', {
      method: 'POST',
      body: JSON.stringify(skill),
    }).then((r) => r.favorites),
  removeFavorite: (name: string) =>
    request<{ favorites: FavoriteSkill[] }>(`/api/skills/favorites/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }).then((r) => r.favorites),
  searchSkills: (query: string) =>
    request<{ skills: SkillSearchResult[] }>(`/api/skills/search?q=${encodeURIComponent(query)}`).then((r) => r.skills),
  getOfficialRepository: () =>
    request<{ repo: string }>('/api/skills/repository/official').then((r) => r.repo),
  analyzeRepository: (source: string) =>
    request<RepositoryAnalysisResult>('/api/skills/repository/inspect', {
      method: 'POST',
      body: JSON.stringify({ source }),
    }),
  installRepositorySkills: (payload: {
    inspectId: string
    skills: string[]
    overwrite: boolean
    metadataMode: 'normalize' | 'preserve'
  }) =>
    request<{ results: RepositoryInstallResult[] }>('/api/skills/repository/install', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.results),

  listAgentTargets: () => request<{ targets: AgentTarget[] }>('/api/agents/targets').then((r) => r.targets),
  openTargetFolder: (path: string) =>
    request<{ ok: boolean; path: string }>('/api/agents/open-target', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  syncToAgents: (payload: { skills: string[]; targets: string[]; overwrite: boolean; mode: SyncMode }) =>
    request<{ results: TargetSyncResult[] }>('/api/agents/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    }).then((r) => r.results),

  getMagpieStatus: () => request<MagpieStatus>('/api/magpie/status'),
  refreshMagpie: () => request<MagpieStatus>('/api/magpie/refresh', { method: 'POST' }),
  syncMagpie: () => request<{ success: boolean; message: string }>('/api/magpie/sync', { method: 'POST' }),
  listMigratableSkills: () => request<{ skills: MigratableSkill[] }>('/api/magpie/migratable').then((r) => r.skills),
  migrateSkillToMagpie: (payload: { agentKey: string; skillName: string; overwrite?: boolean }) =>
    request<{ success: boolean; message: string }>('/api/magpie/migrate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  inspectSkill: (payload: { source: string; skill?: string }) =>
    request<InspectResult>('/api/skills/inspect', { method: 'POST', body: JSON.stringify(payload) }),
  installInspected: (payload: { inspectId: string; overwrite: boolean }) =>
    request<{ name: string; dir: string }>('/api/skills/install-inspected', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importFolder: (files: File[], skillName: string | undefined, overwrite: boolean) => {
    const form = new FormData()
    const paths = files.map((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name)
    form.append('paths', JSON.stringify(paths))
    if (skillName) form.append('skillName', skillName)
    form.append('overwrite', String(overwrite))
    for (const f of files) form.append('files', f, f.name)
    return request<ImportResult>('/api/skills/import-folder', { method: 'POST', body: form })
  },

  importArchive: (file: File, skillName: string | undefined, overwrite: boolean) => {
    const form = new FormData()
    form.append('file', file, file.name)
    if (skillName) form.append('skillName', skillName)
    form.append('overwrite', String(overwrite))
    return request<ImportResult>('/api/skills/import-archive', { method: 'POST', body: form })
  },

  async install(payload: InstallPayload, handlers: InstallHandlers): Promise<void> {
    const res = await fetch(`${API_BASE}/api/skills/install`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}))
      handlers.onError((data as { error?: string }).error ?? `请求失败：${res.status}`)
      return
    }

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    let completed = false

    const dispatch = (block: string) => {
      const event = /^event: (.+)$/m.exec(block)?.[1]
      const raw = /^data: (.+)$/m.exec(block)?.[1]
      if (!event || !raw) return
      const data = JSON.parse(raw)
      if (event === 'log') handlers.onLog(data.line)
      else if (event === 'done') {
        completed = true
        handlers.onDone(data)
      } else if (event === 'error') {
        completed = true
        handlers.onError(data.message)
      }
    }

    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      let idx: number
      while ((idx = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 2)
        dispatch(block)
      }
    }

    if (buffer.trim()) dispatch(buffer.trim())
    if (!completed) {
      handlers.onError('安装连接意外中断，请检查服务端状态')
    }
  },
}
