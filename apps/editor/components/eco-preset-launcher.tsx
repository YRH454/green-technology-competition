'use client'

import { ArrowUpRight } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { buildEcoPresetGraph, ECO_PRESETS, type EcoPresetId, type EcoPresetMeta } from '@/lib/eco-presets'
import { cn } from '@/lib/utils'

const PRESET_THUMBNAILS: Record<EcoPresetId, string> = {
  'rural-zero-carbon': '/presets/rural-zero-carbon.png',
  'eco-community-2f': '/presets/eco-community-2f.png',
  'baseline-retrofit': '/presets/baseline-retrofit.png',
}

const BADGE_STYLES: Record<EcoPresetMeta['badgeTone'], string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  sky: 'bg-sky-50 text-sky-700 border-sky-200/80',
  amber: 'bg-amber-50 text-amber-700 border-amber-200/80',
}

export function EcoPresetLauncher() {
  const router = useRouter()
  const [creatingId, setCreatingId] = useState<EcoPresetId | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleLaunch = async (preset: EcoPresetMeta) => {
    setCreatingId(preset.id)
    setError(null)
    try {
      const graph = buildEcoPresetGraph(preset.id)
      const response = await fetch('/api/scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: preset.name,
          graph,
        }),
      })
      if (!response.ok) {
        setError(`创建场景失败（HTTP ${response.status}）`)
        return
      }
      const meta = (await response.json()) as { id: string }
      router.push(`/project/${meta.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建场景失败')
    } finally {
      setCreatingId(null)
    }
  }

  return (
    <section id="presets">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="font-semibold text-base text-zinc-950 tracking-tight">3D 示范样板</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            点击任一样板直接进入交互式 3D 工坊，默认以极速流畅模式渲染
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-red-700 text-xs">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {ECO_PRESETS.map((preset) => {
          const isLoading = creatingId === preset.id
          return (
            <button
              className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/90 bg-white text-left shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md disabled:opacity-60"
              data-eco-preset={preset.id}
              disabled={creatingId !== null}
              key={preset.id}
              onClick={() => void handleLaunch(preset)}
              type="button"
            >
              {/* Real 3D Architectural Preview */}
              <div className="relative aspect-[16/10] w-full overflow-hidden border-zinc-100 border-b bg-zinc-100">
                <img
                  alt={preset.name}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  src={PRESET_THUMBNAILS[preset.id]}
                />
                <span
                  className={cn(
                    'absolute top-3 left-3 inline-flex items-center rounded-full border px-2.5 py-0.5 font-medium text-[11px] backdrop-blur-sm',
                    BADGE_STYLES[preset.badgeTone],
                  )}
                >
                  {preset.badge}
                </span>
              </div>

              {/* Clean Minimal Card Footer */}
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-sm text-zinc-950 transition-colors group-hover:text-emerald-700">
                      {preset.name}
                    </h3>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-900" />
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-500 leading-relaxed">
                    {preset.subtitle}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-zinc-100 border-t pt-3 text-[11px]">
                  <span className="font-mono text-zinc-500">{preset.scaleTag}</span>
                  <span className="font-medium text-zinc-900">
                    {isLoading ? '构建场景中…' : '进入 3D'}
                  </span>
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
