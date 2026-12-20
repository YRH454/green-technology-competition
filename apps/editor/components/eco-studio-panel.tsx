'use client'

import { type AnyNodeId, useScene } from '@aedifex/core'
import { useEditor } from '@aedifex/editor'
import { useViewer } from '@aedifex/viewer'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  FileDown,
  Flower2,
  Footprints,
  Info,
  Layers,
  LocateFixed,
  Sparkles,
  Sun,
  Trees,
  Wand2,
  Wind,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { isFarmhouse } from '@/lib/farm-courtyard'
import { EcoShowcase } from './eco-showcase'
import { category, type ShowMode } from '@/lib/eco-showcase'
import { focusComponent, resetEcoView } from '@/lib/eco-camera'
import { buildEcoPresetGraph, ECO_PRESETS, type EcoPresetId } from '@/lib/eco-presets'
import {
  analyzeEcoScene,
  applyRetrofit,
  ECO_ASSUMPTIONS,
  type EcoGrade,
  type RetrofitActionResult,
  type RetrofitKind,
  retrofitTargets,
} from '@/lib/eco-studio'
import { cn } from '@/lib/utils'

type PanelTab = 'retrofit' | 'metrics' | 'presets'

const PRESET_THUMBS: Record<EcoPresetId, string> = {
  'rural-zero-carbon': '/presets/rural-zero-carbon.png',
  'eco-community-2f': '/presets/eco-community-2f.png',
  'baseline-retrofit': '/presets/baseline-retrofit.png',
}

const GRADE_STYLE: Record<EcoGrade, { badge: string; score: string }> = {
  'A+': { badge: 'border-emerald-200 bg-emerald-50 text-emerald-700', score: 'text-emerald-600' },
  A: { badge: 'border-teal-200 bg-teal-50 text-teal-700', score: 'text-teal-600' },
  B: { badge: 'border-sky-200 bg-sky-50 text-sky-700', score: 'text-sky-600' },
  C: { badge: 'border-amber-200 bg-amber-50 text-amber-700', score: 'text-amber-600' },
}

function ProgressRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-600">{label}</span>
        <span className="font-mono font-medium text-zinc-900 tabular-nums">{value} / 100</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all duration-500"
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  )
}

export function EcoStudioPanel() {
  const nodes = useScene((s) => s.nodes)
  const readOnly = useScene((s) => s.readOnly)
  const selectedIds = useViewer((s) => s.selection.selectedIds)
  const selected = selectedIds.length === 1 ? nodes[selectedIds[0] as AnyNodeId] : undefined
  const targets = useMemo(() => retrofitTargets(nodes), [nodes])
  const complete = Object.values(targets).every(Boolean)
  const levelMode = useViewer((s) => s.levelMode)
  const setLevelMode = useViewer((s) => s.setLevelMode)
  const wallMode = useViewer((s) => s.wallMode)
  const setWallMode = useViewer((s) => s.setWallMode)
  const isFirstPersonMode = useEditor((s) => s.isFirstPersonMode)
  const setFirstPersonMode = useEditor((s) => s.setFirstPersonMode)
  const router = useRouter()

  const metrics = useMemo(() => analyzeEcoScene(nodes), [nodes])
  const [activeTab, setActiveTab] = useState<PanelTab>('retrofit')
  const [feedback, setFeedback] = useState<RetrofitActionResult | null>(null)
  const [showAssumptions, setShowAssumptions] = useState(false)
  const [launchingPreset, setLaunchingPreset] = useState<EcoPresetId | null>(null)

  const [show, setShow] = useState<{
    mode: ShowMode
    stillView?: boolean
    nodes: typeof nodes
    baseline?: string[]
  } | null>(null)
  const measures = Object.values(nodes).filter((n) => n.visible !== false && category(n.type))
  const farm = isFarmhouse(Object.values(nodes))
  const openShow = (mode: ShowMode, before?: typeof nodes, stillView = false) => {
    const scene = useScene.getState()
    const key = 'eco-baseline:' + scene.rootNodeIds[0]
    let baseline =
      before &&
      Object.values(before)
        .filter((n) => category(n.type))
        .map((n) => String(n.id))
    try {
      if (baseline) sessionStorage.setItem(key, JSON.stringify(baseline))
      else {
        const previous = JSON.parse(sessionStorage.getItem(key) ?? 'null')
        if (Array.isArray(previous) && measures.some((n) => !previous.includes(n.id)))
          baseline = previous
      }
    } catch {
      /* Storage is optional in private windows. */
    }
    useEditor.getState().setViewMode('3d')
    setLevelMode('stacked')
    setWallMode('up')
    resetEcoView()
    setShow({ mode, nodes: scene.nodes, baseline, stillView })
  }
  const launched = useRef(false)
  useEffect(() => {
    if (launched.current || !farm || !complete) return
    const mode = new URLSearchParams(window.location.search).get('farm')
    if (mode !== 'after' && mode !== 'compare' && mode !== 'play') return
    let frame = 0
    function enter() {
      if (!document.querySelector('[data-aedifex-viewer-3d][aria-busy="false"] canvas')) {
        frame = requestAnimationFrame(enter)
        return
      }
      launched.current = true
      setShow({
        mode: mode === 'compare' ? 'wipe' : 'play',
        nodes: useScene.getState().nodes,
        stillView: mode === 'after',
      })
    }
    enter()
    return () => cancelAnimationFrame(frame)
  }, [complete, farm])
  const gradeTheme = GRADE_STYLE[metrics.grade]

  useEffect(
    () =>
      useScene.temporal.subscribe((next, prev) => {
        if (next.pastStates !== prev.pastStates || next.futureStates !== prev.futureStates) {
          setFeedback(null)
        }
      }),
    [],
  )

  const runRetrofit = (kind: RetrofitKind | 'all') => {
    const result = applyRetrofit(kind)
    if (kind === 'all' && result.addedCount > 0) openShow('play', nodes)
    setFeedback(result)
  }

  const handleExportEcoReport = () => {
    const building = Object.values(nodes).find((n) => n.type === 'building')
    const title = building?.name || '绿构低碳建筑方案'
    const now = new Date().toLocaleString('zh-CN')
    const lines = [
      `# 绿构 · EcoSpace 低碳改造评估报告`,
      ``,
      `- **评估方案**：${title}`,
      `- **生成时间**：${now}`,
      `- **绿构综合评分**：**${metrics.score} / 100**（${metrics.grade} · ${metrics.gradeLabel}）`,
      `- **建筑规模**：${metrics.levelCount || 1} 层，建筑面积约 ${metrics.floorAreaM2.toFixed(1)} m²`,
      ``,
      `## 一、四维加权评分`,
      `| 评估维度 | 得分 | 关键配置 |`,
      `| --- | ---: | --- |`,
      `| 光伏绿电 (38%) | ${metrics.scores.energy} / 100 | 装机 ${metrics.solarCapacityKw.toFixed(2)} kWp（${metrics.solarModuleCount} 块组件），年发电 ${metrics.annualSolarKwh.toLocaleString()} kWh |`,
      `| 生态固碳 (28%) | ${metrics.scores.ecology} / 100 | 树木 ${metrics.treeCount} 株，绿地总面积 ${metrics.totalGreenAreaM2.toFixed(1)} m²（绿地率 ${metrics.greenRatioPct.toFixed(1)}%） |`,
      `| 采光通风 (18%) | ${metrics.scores.passive} / 100 | 窗墙比 ${metrics.windowWallRatioPct.toFixed(1)}%（立面窗 ${metrics.windowCount}、天窗 ${metrics.skylightCount}、通风脊 ${metrics.ventCount}） |`,
      `| 雨水集蓄 (16%) | ${metrics.scores.rainwater} / 100 | 天沟 ${metrics.gutterCount} 段（${metrics.gutterLengthM.toFixed(1)} m），年集雨 ${metrics.annualRainwaterM3.toFixed(1)} m³ |`,
      ``,
      `## 二、年度减碳与经济效益`,
      `- **预计年总减碳量**：${metrics.annualTotalCo2Kg.toLocaleString()} kg CO₂e/年（${(metrics.annualTotalCo2Kg / 1000).toFixed(2)} tCO₂e/年）`,
      `- **预计年省电费**：¥${metrics.annualElectricitySavingsRmb.toLocaleString()}/年`,
      metrics.paybackYears ? `- **光伏静态投资回收期**：约 ${metrics.paybackYears} 年` : `- **光伏静态投资回收期**：尚未加装光伏`,
      ``,
      `## 三、公开物理测算口径`,
      `- 单晶硅功率密度：${ECO_ASSUMPTIONS.pvPowerDensityKwPerM2 * 1000} W/m²；年等效满发小时：${ECO_ASSUMPTIONS.pvAnnualEquivalentHours} h`,
      `- 电网排放因子：${ECO_ASSUMPTIONS.gridCo2KgPerKwh} kg CO₂/kWh；参考电价：¥${ECO_ASSUMPTIONS.electricityPriceRmbPerKwh}/kWh`,
      `- 年降雨量基准：${ECO_ASSUMPTIONS.annualRainfallM * 1000} mm；屋面径流集蓄效率：${Math.round(ECO_ASSUMPTIONS.gutterRunoffEfficiency * 100)}%`,
      ``,
      `> 本报告由 绿构 · EcoSpace 基于三维场景实时几何尺寸自动测算生成，供方案预评估与答辩展示参考。`,
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `绿构低碳评估报告-${title}.md`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }

  const handleOpenPreset = async (presetId: EcoPresetId) => {
    setLaunchingPreset(presetId)
    try {
      const preset = ECO_PRESETS.find((p) => p.id === presetId)
      const graph = buildEcoPresetGraph(presetId)
      const res = await fetch('/api/scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: preset?.name ?? '绿构生态方案', graph }),
      })
      if (!res.ok) {
        setFeedback({ ok: false, addedCount: 0, message: `创建示范样板失败（HTTP ${res.status}）` })
        return
      }
      const meta = (await res.json()) as { id: string }
      router.push(`/project/${meta.id}`)
    } catch (err) {
      setFeedback({
        ok: false,
        addedCount: 0,
        message: err instanceof Error ? err.message : '创建示范样板失败',
      })
    } finally {
      setLaunchingPreset(null)
    }
  }

  return (
    <div className="flex h-full flex-col bg-white text-zinc-950">
      {show && <EcoShowcase {...show} initial={show.mode} close={() => setShow(null)} />}
      {/* Compact Score Summary Header */}
      <div className="border-zinc-200/80 border-b px-4 py-3.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-zinc-500">绿构综合评分</div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span
                className={cn('font-mono font-semibold text-2xl tabular-nums', gradeTheme.score)}
              >
                {metrics.score}
              </span>
              <span
                className={cn(
                  'rounded-md border px-1.5 py-0.5 font-medium text-[11px]',
                  gradeTheme.badge,
                )}
              >
                {metrics.grade} · {metrics.gradeLabel}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-zinc-500">预计年减碳</div>
            <div className="mt-0.5 font-mono font-semibold text-base text-zinc-900 tabular-nums">
              {metrics.annualTotalCo2Kg >= 1000
                ? `${(metrics.annualTotalCo2Kg / 1000).toFixed(2)} t`
                : `${metrics.annualTotalCo2Kg} kg`}
            </div>
          </div>
        </div>

        {/* Clean shadcn/ui 3-Segment Control */}
        <div className="mt-3.5 grid grid-cols-3 rounded-lg bg-zinc-100 p-0.5 text-xs">
          {(
            [
              ['retrofit', '3D 改造'],
              ['metrics', '低碳评估'],
              ['presets', '示范样板'],
            ] as const
          ).map(([id, label]) => (
            <button
              className={cn(
                'rounded-md py-1.5 font-medium transition-all',
                activeTab === id
                  ? 'bg-white text-zinc-950 shadow-xs'
                  : 'text-zinc-500 hover:text-zinc-900',
              )}
              key={id}
              aria-pressed={activeTab === id}
              onClick={() => {
                setActiveTab(id)
                setFeedback(null)
              }}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Clean Tab Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {feedback && !feedback.ok && (
          <div role="alert" className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
            {feedback.message}
          </div>
        )}

        {/* TAB 1: 3D RETROFIT ACTIONS */}
        {activeTab === 'retrofit' && (
          <div className="space-y-5">
            <div>
              <button
                className={cn(
                  'flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2.5 font-medium text-sm transition-colors',
                  complete
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-zinc-900 text-white hover:bg-zinc-800 disabled:opacity-50',
                )}
                data-eco-action="full-upgrade"
                disabled={readOnly || complete}
                onClick={() => runRetrofit('all')}
                type="button"
              >
                {complete ? <Check size={16} /> : <Sparkles className="h-4 w-4 text-emerald-400" />}
                <span>{complete ? '全套改造已完成' : '一键完成全套改造'}</span>
              </button>
              <p role="status" className="mt-2 text-center text-[11px] text-zinc-500">
                {feedback?.ok
                  ? feedback.message
                  : complete
                    ? '点击下方构件，在场景中查看细节'
                    : '仅补齐缺少的构件 · Ctrl+Z 整组撤销'}
              </p>
              {farm && complete && (
                <button
                  type="button"
                  onClick={() => openShow('play', undefined, true)}
                  className="mt-3 w-full rounded-xl bg-zinc-900 py-2.5 font-medium text-sm text-white hover:bg-zinc-800"
                >
                  查看农宅写实效果
                </button>
              )}
              {measures.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => openShow('play')}
                    className="rounded-lg border border-zinc-200 py-2 text-xs hover:bg-zinc-50"
                  >
                    播放改造过程
                  </button>
                  <button
                    type="button"
                    onClick={() => openShow('wipe')}
                    className="rounded-lg bg-emerald-700 py-2 text-xs font-medium text-white hover:bg-emerald-800"
                  >
                    改造前后对比
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-medium text-xs text-zinc-500">单项绿色构件</div>

              {(
                [
                  {
                    id: 'solar',
                    icon: Sun,
                    title: '屋顶分布式光伏阵列',
                    desc: `${metrics.solarCapacityKw.toFixed(1)} kWp · ${metrics.solarModuleCount} 块组件`,
                    types: ['solar-panel'],
                  },
                  {
                    id: 'passive',
                    icon: Droplets,
                    title: '雨水天沟 · 通风脊 · 天窗',
                    desc: `天沟 ${metrics.gutterCount} 段 · 天窗 ${metrics.skylightCount} · 通风脊 ${metrics.ventCount}`,
                    types: ['gutter', 'skylight', 'ridge-vent'],
                  },
                  {
                    id: 'trees',
                    icon: Trees,
                    title: '防风松林与遮阴乔木',
                    desc: `已种植 ${metrics.treeCount} 株树木`,
                    types: ['trees:tree'],
                  },
                  {
                    id: 'garden',
                    icon: Flower2,
                    title: '海绵草坪与雨水花园',
                    desc:
                      metrics.lawnAreaM2 > 0
                        ? `绿地约 ${metrics.totalGreenAreaM2.toFixed(0)} m²`
                        : '尚未铺设草坪和花境',
                    types: ['trees:lawn', 'trees:planting', 'trees:hedge'],
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon
                const target = targets[item.id]
                const active = selected && item.types.some((type: string) => type === selected.type)
                return (
                  <button
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors disabled:opacity-50',
                      active
                        ? 'border-emerald-500 bg-emerald-50/60'
                        : 'border-zinc-200/90 bg-white hover:border-zinc-300 hover:bg-zinc-50',
                    )}
                    data-eco-action={item.id}
                    disabled={readOnly && !target}
                    key={item.id}
                    onClick={() =>
                      target ? focusComponent(active ? selected : target) : runRetrofit(item.id)
                    }
                    type="button"
                  >
                    <div
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                        target
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600',
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-xs text-zinc-900">{item.title}</div>
                      <div className="mt-0.5 truncate text-[11px] text-zinc-500">{item.desc}</div>
                    </div>
                    {target ? (
                      <span className="flex shrink-0 items-center gap-1 text-[11px] text-emerald-700">
                        <LocateFixed size={13} />
                        定位
                      </span>
                    ) : (
                      <span className="shrink-0 font-medium text-[11px] text-zinc-500">添加</span>
                    )}
                  </button>
                )
              })}
              {selected && (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 rounded-lg bg-zinc-100 px-3 py-2 text-xs hover:bg-zinc-200"
                  onClick={() => focusComponent(selected)}
                >
                  <span className="shrink-0 text-zinc-500">已选中</span>
                  <span className="truncate">{selected.name || selected.type}</span>
                  <LocateFixed className="ml-auto shrink-0" size={14} />
                </button>
              )}
            </div>

            <div className="space-y-2 border-zinc-100 border-t pt-4">
              <div className="font-medium text-xs text-zinc-500">展示视角</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border py-2 font-medium text-xs transition-colors',
                    levelMode === 'exploded'
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                  )}
                  data-eco-view="exploded"
                  aria-pressed={levelMode === 'exploded'}
                  onClick={() => setLevelMode(levelMode === 'exploded' ? 'stacked' : 'exploded')}
                  type="button"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{levelMode === 'exploded' ? '还原堆叠' : '爆炸分层'}</span>
                </button>
                <button
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border py-2 font-medium text-xs transition-colors',
                    wallMode === 'cutaway'
                      ? 'border-zinc-900 bg-zinc-900 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                  )}
                  data-eco-view="cutaway"
                  aria-pressed={wallMode === 'cutaway'}
                  onClick={() => setWallMode(wallMode === 'cutaway' ? 'up' : 'cutaway')}
                  type="button"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>{wallMode === 'cutaway' ? '全高外观' : '墙体剖切'}</span>
                </button>
                <button
                  className={cn(
                    'col-span-2 flex items-center justify-center gap-1.5 rounded-lg border py-2 font-medium text-xs transition-colors',
                    isFirstPersonMode
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
                  )}
                  onClick={() => setFirstPersonMode(!isFirstPersonMode)}
                  type="button"
                >
                  <Footprints className="h-3.5 w-3.5" />
                  <span>{isFirstPersonMode ? '退出漫游' : '第一人称步入漫游 (WASD)'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DETAILED ECO METRICS & METHODOLOGY */}
        {activeTab === 'metrics' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span>屋顶光伏</span>
                </div>
                <div className="mt-1 font-mono font-semibold text-base text-zinc-900 tabular-nums">
                  {metrics.solarCapacityKw.toFixed(1)} kWp
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  年发电 {metrics.annualSolarKwh.toLocaleString()} kWh
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <Trees className="h-3.5 w-3.5 text-emerald-600" />
                  <span>生态绿量</span>
                </div>
                <div className="mt-1 font-mono font-semibold text-base text-zinc-900 tabular-nums">
                  {metrics.totalGreenAreaM2.toFixed(0)} m²
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  绿地率 {metrics.greenRatioPct.toFixed(0)}%
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <Droplets className="h-3.5 w-3.5 text-sky-600" />
                  <span>雨水集蓄</span>
                </div>
                <div className="mt-1 font-mono font-semibold text-base text-zinc-900 tabular-nums">
                  {metrics.annualRainwaterM3.toFixed(1)} m³/年
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  天沟 {metrics.gutterLengthM.toFixed(1)} m
                </div>
              </div>

              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                  <Wind className="h-3.5 w-3.5 text-zinc-600" />
                  <span>采光通风</span>
                </div>
                <div className="mt-1 font-mono font-semibold text-base text-zinc-900 tabular-nums">
                  {metrics.windowWallRatioPct.toFixed(0)}%
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                  窗 {metrics.windowCount} · 天窗 {metrics.skylightCount}
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-white p-3.5">
              <ProgressRow label="光伏绿电" value={metrics.scores.energy} />
              <ProgressRow label="生态固碳" value={metrics.scores.ecology} />
              <ProgressRow label="采光通风" value={metrics.scores.passive} />
              <ProgressRow label="雨水集蓄" value={metrics.scores.rainwater} />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs">
              <span className="text-zinc-600">
                {metrics.levelCount || 1} 层 · 约 {metrics.floorAreaM2.toFixed(0)} m²
              </span>
              <span className="font-mono font-medium text-emerald-700 tabular-nums">
                年省 ¥{metrics.annualElectricitySavingsRmb.toLocaleString()}
                {metrics.paybackYears ? ` · 回收 ${metrics.paybackYears}年` : ''}
              </span>
            </div>

            {metrics.suggestions.length > 0 && (
              <div className="space-y-2">
                <div className="font-medium text-xs text-zinc-500">优化建议</div>
                {metrics.suggestions.map((s) => (
                  <div
                    className="rounded-xl border border-zinc-200/80 bg-white p-3 text-xs"
                    key={s.id}
                  >
                    <div className="font-medium text-zinc-900">{s.title}</div>
                    <p className="mt-1 text-[11px] text-zinc-500 leading-relaxed">{s.detail}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <button
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 font-medium text-xs text-zinc-800 transition-colors hover:bg-zinc-50"
                data-eco-action="export-report"
                onClick={handleExportEcoReport}
                type="button"
              >
                <FileDown className="h-3.5 w-3.5 text-emerald-600" />
                <span>导出低碳评估报告 (.md)</span>
              </button>
              <button
                className="flex w-full items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-100"
                onClick={() => setShowAssumptions((v) => !v)}
                type="button"
              >
                <span className="flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5" />
                  <span>测算参数与公开口径</span>
                </span>
                {showAssumptions ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showAssumptions && (
                <div className="mt-2 space-y-1.5 rounded-xl border border-zinc-200 bg-white p-3 text-[11px] text-zinc-500 leading-relaxed">
                  <p>基于当前 3D 场景构件实时几何尺寸估算（方案预评估口径）：</p>
                  <p>
                    · 光伏：单晶硅 {ECO_ASSUMPTIONS.pvPowerDensityKwPerM2 * 1000} W/m²，年等效满发{' '}
                    {ECO_ASSUMPTIONS.pvAnnualEquivalentHours} h，电网排碳因子{' '}
                    {ECO_ASSUMPTIONS.gridCo2KgPerKwh} kg CO₂/kWh。
                  </p>
                  <p>
                    · 雨水：参考年降雨量 {ECO_ASSUMPTIONS.annualRainfallM * 1000} mm，天沟集蓄效率{' '}
                    {Math.round(ECO_ASSUMPTIONS.gutterRunoffEfficiency * 100)}%。
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SWITCH / CREATE PRESETS */}
        {activeTab === 'presets' && (
          <div className="space-y-3">
            {ECO_PRESETS.map((preset) => (
              <button
                className="group flex w-full flex-col overflow-hidden rounded-xl border border-zinc-200/90 bg-white text-left transition-all hover:border-zinc-300 hover:shadow-xs disabled:opacity-60"
                disabled={launchingPreset !== null}
                key={preset.id}
                onClick={() => void handleOpenPreset(preset.id)}
                type="button"
              >
                <div className="aspect-[16/9] w-full overflow-hidden border-zinc-100 border-b bg-zinc-100">
                  <img
                    alt={preset.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    src={PRESET_THUMBS[preset.id]}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-xs text-zinc-900">{preset.name}</div>
                    <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                      {preset.scaleTag}
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-medium text-[11px] text-zinc-900">
                    {launchingPreset === preset.id ? '生成中…' : '打开'}
                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
