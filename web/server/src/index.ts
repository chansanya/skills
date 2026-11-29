import fs from 'node:fs/promises'
import path from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import { listTargets, openTargetFolder, syncToAgents, validateAgentSync } from './agents.js'
import { HOST, PORT, REPO_ROOT, initRepoRoot } from './config.js'
import { HttpError } from './errors.js'
import { importArchive, importFolder, uploadMiddleware } from './import.js'
import { inspectSkill, installInspected, installSkill, validateInstall } from './install.js'
import {
  getMagpieStatus,
  invalidateMagpieCache,
  migrateSkillToMagpie,
  scanMigratableSkills,
  syncMagpieLibrary,
} from './magpie.js'
import { DEFAULT_OFFICIAL_REPO, analyzeRepository, installRepositorySkills } from './repository.js'
import { searchSkills } from './search.js'
import { addFavorite, listFavorites, removeFavorite } from './favorites.js'
import { getSkill, getSkillFile, listSkills, saveSkillFile } from './skills.js'

const ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost', 'tauri.localhost'])

const hostname = (value: string): string | null => {
  try {
    return new URL(value.includes('://') ? value : `http://${value}`).hostname
  } catch {
    return null
  }
}

const app = express()
app.disable('x-powered-by')

app.use((req, res, next) => {
  const origin = req.headers.origin
  if (origin) {
    const originHost = hostname(origin)
    if (originHost && ALLOWED_HOSTS.has(originHost)) {
      res.setHeader('Access-Control-Allow-Origin', origin)
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    }
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204)
    return
  }
  const host = hostname(req.headers.host ?? '')
  if (!host || !ALLOWED_HOSTS.has(host) || (origin && !ALLOWED_HOSTS.has(hostname(origin) ?? ''))) {
    res.status(403).json({ error: '仅允许本机访问' })
    return
  }
  next()
})

app.use('/api/skills/:name/file', express.json({ limit: '2mb' }))
app.use(express.json({ limit: '32kb' }))

app.get('/api/skills', async (_req, res) => {
  res.json({ skills: await listSkills() })
})

app.get('/api/skills/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q : ''
  res.json({ skills: await searchSkills(query) })
})

app.get('/api/skills/recommended', async (_req, res) => {
  const filePath = path.join(REPO_ROOT, 'recommended-skills.json')
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    res.json({ skills: JSON.parse(raw) })
  } catch {
    res.json({ skills: [] })
  }
})

app.get('/api/skills/favorites', async (_req, res) => {
  res.json({ favorites: await listFavorites() })
})

app.post('/api/skills/favorites', async (req, res) => {
  res.json({ favorites: await addFavorite(req.body) })
})

app.delete('/api/skills/favorites/:name', async (req, res) => {
  res.json({ favorites: await removeFavorite(req.params.name) })
})

app.get('/api/skills/repository/official', async (_req, res) => {
  res.json({ repo: DEFAULT_OFFICIAL_REPO })
})

app.post('/api/skills/repository/inspect', async (req, res) => {
  res.json(await analyzeRepository(req.body))
})

app.post('/api/skills/repository/install', async (req, res) => {
  res.json(await installRepositorySkills(req.body))
})

app.get('/api/skills/:name/file', async (req, res) => {
  const filePath = typeof req.query.path === 'string' ? req.query.path : ''
  if (!filePath) throw new HttpError(400, '缺少 path 参数')
  const file = await getSkillFile(req.params.name, filePath)
  if (!file) throw new HttpError(404, `未找到文件：${filePath}`)
  res.json(file)
})

app.put('/api/skills/:name/file', async (req, res) => {
  const origin = req.headers.origin
  const allowedOrigins = new Set([
    'http://127.0.0.1:5173',
    'http://localhost:5173',
    'http://127.0.0.1:3001',
    'http://localhost:3001',
    'http://tauri.localhost',
    'tauri://localhost',
  ])
  if (!origin || !allowedOrigins.has(origin)) {
    throw new HttpError(403, '不允许从当前来源编辑文件')
  }
  if (!req.is('application/json')) throw new HttpError(415, '请求必须使用 application/json')
  const filePath = typeof req.query.path === 'string' ? req.query.path : ''
  await saveSkillFile(req.params.name, filePath, req.body?.content, req.body?.original)
  res.json({ ok: true })
})

app.get('/api/skills/:name', async (req, res) => {
  const skill = await getSkill(req.params.name)
  if (!skill) throw new HttpError(404, `未找到 Skill：${req.params.name}`)
  res.json(skill)
})

app.post('/api/skills/inspect', async (req, res) => {
  res.json(await inspectSkill(req.body))
})

app.post('/api/skills/install-inspected', async (req, res) => {
  res.json(await installInspected(req.body))
})

app.post('/api/skills/install', async (req, res) => {
  const request = await validateInstall(req.body)

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })

  const ac = new AbortController()
  res.on('close', () => {
    if (!res.writableEnded) ac.abort()
  })

  const send = (event: string, data: unknown) => {
    if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  try {
    const result = await installSkill(request, (line) => send('log', { line }), ac.signal)
    send('done', result)
  } catch (err) {
    if (!ac.signal.aborted) {
      send('error', { message: err instanceof Error ? err.message : String(err) })
    }
  } finally {
    if (!res.writableEnded) res.end()
  }
})

app.post('/api/skills/import-folder', uploadMiddleware('folder'), async (req, res) => {
  const files = req.files as Express.Multer.File[] | undefined
  res.json(await importFolder(files, req.body))
})

app.post('/api/skills/import-archive', uploadMiddleware('archive'), async (req, res) => {
  res.json(await importArchive(req.file, req.body))
})

app.get('/api/agents/targets', async (_req, res) => {
  res.json({ targets: await listTargets() })
})

app.post('/api/agents/sync', async (req, res) => {
  const request = await validateAgentSync(req.body)
  res.json({ results: await syncToAgents(request) })
})

app.post('/api/agents/open-target', async (req, res) => {
  const { path: targetPath } = req.body ?? {}
  if (!targetPath || typeof targetPath !== 'string') {
    throw new HttpError(400, '缺少 path 参数')
  }
  res.json(await openTargetFolder(targetPath))
})

app.get('/api/magpie/status', async (_req, res) => {
  res.json(await getMagpieStatus())
})

app.post('/api/magpie/refresh', async (_req, res) => {
  invalidateMagpieCache()
  res.json(await getMagpieStatus(true))
})

app.post('/api/magpie/sync', async (_req, res) => {
  res.json(await syncMagpieLibrary())
})

app.get('/api/magpie/migratable', async (_req, res) => {
  res.json({ skills: await scanMigratableSkills() })
})

app.post('/api/magpie/migrate', async (req, res) => {
  const { agentKey, skillName, overwrite } = req.body ?? {}
  if (!agentKey || typeof agentKey !== 'string') {
    throw new HttpError(400, '缺少 agentKey 参数')
  }
  if (!skillName || typeof skillName !== 'string') {
    throw new HttpError(400, '缺少 skillName 参数')
  }
  const result = await migrateSkillToMagpie(agentKey, skillName, overwrite === true)
  if (!result.success) {
    throw new HttpError(400, result.message)
  }
  res.json(result)
})

app.use('/api', (_req, res) => {
  res.status(404).json({ error: '接口不存在' })
})

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = err instanceof HttpError ? err.status : (err as { status?: number })?.status ?? 500
  const message = err instanceof Error ? err.message : String(err)
  if (status >= 500) console.error(err)
  if (res.headersSent) {
    res.end()
    return
  }
  res.status(status).json({ error: message })
})

initRepoRoot()
  .catch((err) => console.warn('[skills server] initRepoRoot error:', err))
  .finally(() => {
    app.listen(PORT, HOST, () => {
      console.log(`skills server listening on http://${HOST}:${PORT} (repo: ${REPO_ROOT})`)
    })
  })
