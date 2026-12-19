import {
  Bot,
  Box,
  FolderKanban,
  LayoutGrid,
  Settings,
  Sparkles,
  Zap,
} from 'lucide-react'
import Link from 'next/link'
import { AedifexLogo, AppShell } from '@/components/app-shell'
import { CreateProjectButton } from '@/components/create-project-button'
import { EcoPresetLauncher } from '@/components/eco-preset-launcher'
import { SceneCard, type SceneCardData } from '@/components/scene-card'
import { getSceneOperations } from '@/lib/scene-store-server'
import { sceneThumbnailUrl } from '@/lib/scene-thumbnails'

export const dynamic = 'force-dynamic'

const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

async function fetchScenes(): Promise<SceneCardData[]> {
  const operations = await getSceneOperations()
  const scenes = await operations.listScenes({ limit: 50 })
  return Promise.all(
    scenes.map(async (scene) => ({
      id: scene.id,
      name: scene.name,
      version: scene.version,
      nodeCount: scene.nodeCount,
      thumbnailUrl: scene.thumbnailUrl ?? (await sceneThumbnailUrl(scene.id)),
      updatedAt: scene.updatedAt,
      updatedLabel: dateFormat.format(new Date(scene.updatedAt)),
    })),
  )
}

function nextProjectNumber(names: string[]): number {
  const highest = names.reduce((max, name) => {
    const match = /#(\d+)$/.exec(name.trim())
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return Math.max(highest, names.length) + 1
}

export default async function HomePage() {
  const scenes = await fetchScenes()
  const nextNumber = nextProjectNumber(scenes.map((scene) => scene.name))
  const aiConnected = Boolean(process.env.AI_API_KEY)
  const aiModel = process.env.AI_CHAT_MODEL || 'qwen-plus'

  return (
    <AppShell className="flex">
      {/* Minimalist shadcn/ui Sidebar-07 Left Navigation */}
      <aside className="hidden w-60 shrink-0 flex-col border-zinc-200/80 border-r bg-white lg:flex">
        <div className="flex h-14 items-center border-zinc-100 border-b px-5">
          <Link className="flex items-center" href="/">
            <AedifexLogo />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3 text-sm">
          <div className="px-2.5 pt-2 pb-1.5 font-medium text-[11px] text-zinc-400">工作台</div>
          <a
            className="flex items-center gap-2.5 rounded-lg bg-zinc-100 px-2.5 py-2 font-medium text-zinc-950"
            href="#presets"
          >
            <LayoutGrid className="h-4 w-4 text-zinc-700" />
            <span>3D 示范样板</span>
          </a>
          <a
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
            href="#projects"
          >
            <FolderKanban className="h-4 w-4 text-zinc-400" />
            <span>我的改造方案</span>
            {scenes.length > 0 && (
              <span className="ml-auto rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-600">
                {scenes.length}
              </span>
            )}
          </a>
          <Link
            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-950"
            href="/settings"
          >
            <Settings className="h-4 w-4 text-zinc-400" />
            <span>系统与模型设置</span>
          </Link>
        </nav>

        {/* Clean System Status Footer Card */}
        <div className="space-y-2 border-zinc-100 border-t p-3">
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-zinc-800">
                <Bot className="h-3.5 w-3.5 text-emerald-600" />
                <span>通义千问 AI</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                <span
                  className={
                    aiConnected
                      ? 'h-1.5 w-1.5 rounded-full bg-emerald-500'
                      : 'h-1.5 w-1.5 rounded-full bg-zinc-300'
                  }
                />
                {aiConnected ? '已接入' : '未配置'}
              </span>
            </div>
            <div className="mt-1 font-mono text-[11px] text-zinc-500">{aiModel}</div>
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1">
              <Zap className="h-3 w-3 text-emerald-600" />
              3D 极速渲染默认开启
            </span>
            <span>GLB · Blender</span>
          </div>
        </div>
      </aside>

      {/* Main Clean Workspace Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Crisp Minimal Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-zinc-200/80 border-b bg-white/90 px-6 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <AedifexLogo />
            </div>
            <div className="hidden items-center gap-2 text-sm lg:flex">
              <span className="font-medium text-zinc-950">低碳空间 3D 改造工坊</span>
              <span className="text-zinc-300">/</span>
              <span className="text-zinc-500">工作台</span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              className="hidden items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-950 sm:inline-flex"
              href="/settings"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>系统设置</span>
            </Link>
            <CreateProjectButton nextNumber={nextNumber} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-6 py-8">
          {/* Calm Minimal Editorial Intro Header */}
          <section className="flex flex-col justify-between gap-6 border-zinc-200/70 border-b pb-7 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium text-[11px] text-emerald-700">
                <Sparkles className="h-3 w-3" />
                <span>第三届青年绿色科技创新大赛 · 交互式 3D 绿建平台</span>
              </div>
              <h1 className="mt-3 font-semibold text-2xl text-zinc-950 tracking-tight sm:text-3xl">
                建筑与庭院的实时 3D 低碳改造
              </h1>
              <p className="mt-2 text-sm text-zinc-500 leading-relaxed">
                选择下方样板即可直接进入 3D 交互空间：一键生成屋顶光伏、雨水天沟、生态树阵与花境，实时测算减碳与收益，支持通义千问自然语言改图、爆炸分层与一键导出至 Blender。
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-5 text-xs text-zinc-500">
              <div className="flex items-center gap-1.5">
                <Zap className="h-3.5 w-3.5 text-emerald-600" />
                <span>60FPS 极速模式</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Bot className="h-3.5 w-3.5 text-emerald-600" />
                <span>通义千问 AI</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Box className="h-3.5 w-3.5 text-zinc-700" />
                <span>Blender 联动</span>
              </div>
            </div>
          </section>

          {/* Visual-First 3D Preset Gallery */}
          <EcoPresetLauncher />

          {/* Saved Projects Library */}
          <section id="projects">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-base text-zinc-950 tracking-tight">
                  我的改造方案{scenes.length > 0 ? `（${scenes.length}）` : ''}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500">
                  所有修改自动保存至本地，可随时继续编辑或生成公开预览链接
                </p>
              </div>
            </div>

            {scenes.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-200 border-dashed bg-white py-12 text-center">
                <p className="text-sm text-zinc-500">
                  暂无保存的方案。点击上方任一 3D 样板即可立即体验。
                </p>
                <CreateProjectButton nextNumber={nextNumber} />
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {scenes.map((scene) => (
                  <SceneCard key={scene.id} scene={scene} />
                ))}
              </ul>
            )}
          </section>

          <footer className="border-zinc-200/70 border-t pt-6 pb-2 text-xs text-zinc-400">
            绿构 · EcoSpace 低碳空间工坊 · 基于开源 3D 建筑引擎 Aedifex / Pascal 架构与 shadcn/ui 设计体系构建
          </footer>
        </main>
      </div>
    </AppShell>
  )
}
