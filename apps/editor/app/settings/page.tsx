import { ArrowLeft, Bot, CheckCircle2, ExternalLink } from 'lucide-react'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { AppHeader, AppShell, SECONDARY_PILL } from '@/components/app-shell'
import { resolvePublicUrl } from '@/lib/public-url'
import { resolveAuthMode } from '@/lib/self-host-auth'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '系统设置 · 绿构 EcoSpace' }

async function currentRequest(): Promise<Request> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost'
  const proto = h.get('x-forwarded-proto') ?? 'http'
  return new Request(`${proto}://${host}/settings`, { headers: h })
}

export default async function SettingsPage() {
  const request = await currentRequest()
  const publicUrl = resolvePublicUrl(request)
  const authMode = resolveAuthMode(request)
  const aiConfigured = Boolean(process.env.AI_API_KEY)
  const aiModel = process.env.AI_CHAT_MODEL || 'qwen-plus'
  const aiBaseUrl = process.env.AI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1'
  const agentTokenConfigured = Boolean(process.env.AEDIFEX_SCENE_API_TOKEN)

  return (
    <AppShell>
      <AppHeader />
      <main className="mx-auto max-w-2xl px-6 py-10">
        <Link
          className="-ml-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
          href="/"
        >
          <ArrowLeft className="h-4 w-4" />
          返回工作台
        </Link>
        <h1 className="mt-4 mb-8 font-semibold text-xl text-zinc-950 tracking-tight">系统与模型设置</h1>

        <div className="flex flex-col gap-6">
          <Section title="通义千问 AI 绿色设计助手">
            <Row label="连接状态">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {aiConfigured ? '已接入可用' : '未配置密钥'}
              </span>
            </Row>
            <Row label="当前模型">
              <code className="inline-flex items-center gap-1 font-mono text-xs text-zinc-800">
                <Bot className="h-3.5 w-3.5 text-emerald-600" />
                {aiModel}
              </code>
            </Row>
            <Row label="接口地址">
              <code className="font-mono text-xs text-zinc-600">{aiBaseUrl}</code>
            </Row>
            <p className="px-4 py-3 text-xs text-zinc-500 leading-relaxed">
              进入任意 3D 方案后，点击左侧「AI 助手」或顶部「AI 助手」按钮，即可直接用中文对话调整建筑布局、加装光伏或生成低碳庭院改造建议。
            </p>
          </Section>

          <Section title="本地工坊运行信息">
            <Row label="访问地址">
              <code className="font-mono text-xs">{publicUrl}</code>
            </Row>
            <Row label="运行环境">{process.env.AEDIFEX_RUNTIME_VERSION || '本地开发模式'}</Row>
            <Row label="方案数据目录">
              <code className="font-mono text-xs">{process.env.AEDIFEX_DATA_DIR || '~/.pascal/data'}</code>
            </Row>
            <Row label="场景接口 API">
              <code className="font-mono text-xs">{publicUrl}/api/scenes</code>
            </Row>
            <Row label="外部 Agent 令牌">{agentTokenConfigured ? '已配置' : '本地开放免密'}</Row>
          </Section>

          {authMode === 'password' && (
            <Section title="账户状态">
              <div className="flex items-center justify-between gap-4 px-4 py-3">
                <p className="text-sm text-zinc-500">当前以管理员身份登录。</p>
                <form action="/api/auth/logout" method="post">
                  <button className={SECONDARY_PILL} type="submit">
                    退出登录
                  </button>
                </form>
              </div>
            </Section>
          )}

          <Section title="开源引擎与 Blender 联动">
            <ExternalRow href="https://github.com/TangSY/aedifex" label="底层 3D 引擎源码 (Aedifex / MIT)" />
            <ExternalRow href="https://ui.shadcn.com" label="界面设计规范 (shadcn/ui)" />
          </Section>
        </div>
      </main>
    </AppShell>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-medium text-xs text-zinc-500">{title}</h2>
      <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        {children}
      </div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <span className="shrink-0 text-zinc-500">{label}</span>
      <span className="min-w-0 truncate text-right text-zinc-900">{children}</span>
    </div>
  )
}

function ExternalRow({ href, label }: { href: string; label: string }) {
  return (
    <a
      className="flex items-center justify-between gap-4 px-4 py-3 text-sm text-zinc-800 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-zinc-50"
      href={href}
      rel="noreferrer"
      target="_blank"
    >
      <span>{label}</span>
      <span className="flex items-center gap-1.5 text-xs text-zinc-400">
        {href.replace(/^https:\/\//, '')}
        <ExternalLink className="h-3.5 w-3.5" />
      </span>
    </a>
  )
}
