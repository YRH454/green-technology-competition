'use client'

import { type AnyNode } from '@aedifex/core'
import {
  Columns2,
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Scan,
  SkipForward,
  SplitSquareHorizontal,
  Sun,
  Sunrise,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  category,
  createStage,
  duration,
  fraction,
  stages,
  type ShowMode,
} from '@/lib/eco-showcase'
import { analyzeEcoScene, type RetrofitKind } from '@/lib/eco-studio'
import { type FarmLighting, isFarmhouse } from '@/lib/farm-courtyard'

const views = [
  ['play', '改造过程', Film],
  ['wipe', '滑动对比', SplitSquareHorizontal],
  ['split', '双屏联动', Columns2],
] as const

export function EcoShowcase({
  nodes,
  initial,
  stillView,
  close,
  baseline,
}: {
  nodes: Record<string, AnyNode>
  stillView?: boolean
  initial: ShowMode
  close: () => void
  baseline?: string[]
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof createStage> | null>(null)
  const [mode, setMode] = useState<ShowMode>(initial)
  const [time, setTime] = useState(stillView ? duration : 0)
  const [slider, setSlider] = useState(50)
  const [playing, setPlaying] = useState(initial === 'play' && !stillView)
  const [ready, setReady] = useState(false)
  const [loadProgress, setLoadProgress] = useState(0)
  const [reloadNonce, setReloadNonce] = useState(0)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [lighting, setLighting] = useState<FarmLighting>('daylight')
  const [lightingBusy, setLightingBusy] = useState(false)

  const list = useMemo(() => Object.values(nodes).filter((n) => n.visible !== false), [nodes])
  const farm = useMemo(() => isFarmhouse(list), [list])
  const changes = useMemo(
    () =>
      new Set(
        list.filter((n) => category(n.type) && !baseline?.includes(n.id)).map((n) => String(n.id)),
      ),
    [list, baseline],
  )
  const options = useMemo(
    () => stages.filter((s) => list.some((n) => changes.has(n.id) && category(n.type) === s.key)),
    [list, changes],
  )
  const [enabled, setEnabled] = useState(() => new Set<RetrofitKind>(options.map((s) => s.key)))

  // Refs keep the RAF render loop & keyboard handler stable without tearing down 60x/sec.
  const renderStateRef = useRef({ mode, time, slider, enabled, playing })
  renderStateRef.current = { mode, time, slider, enabled, playing }

  const isBeforeStill = farm && mode === 'play' && !playing && time === 0
  const isAfterStill = farm && mode === 'play' && !playing && time === duration
  const exportAfter = !isBeforeStill

  async function saveHouse() {
    if (!stage.current || exporting) return
    setExporting(true)
    setExportError('')
    try {
      const blob = await stage.current.exportHouse(exportAfter)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = exportAfter ? 'EcoSpace-Farm-After.glb' : 'EcoSpace-Farm-Before.glb'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setExportError('导出失败，请重试')
    } finally {
      setExporting(false)
    }
  }

  async function toggleLighting() {
    if (!stage.current || lightingBusy) return
    const next: FarmLighting = lighting === 'daylight' ? 'sunrise' : 'daylight'
    setLightingBusy(true)
    try {
      await stage.current.setLighting(next)
      setLighting(next)
    } finally {
      setLightingBusy(false)
    }
  }

  const estimates = useMemo(() => {
    const selected = list.filter((n) => !changes.has(n.id))
    const compute = () => analyzeEcoScene(Object.fromEntries(selected.map((n) => [n.id, n])))
    const results = [compute()]
    for (const s of stages) {
      if (enabled.has(s.key))
        selected.push(...list.filter((n) => changes.has(n.id) && category(n.type) === s.key))
      results.push(compute())
    }
    return results
  }, [changes, list, enabled])

  const before = estimates[0]!
  const value = (key: 'score' | 'annualTotalCo2Kg' | 'annualSolarKwh' | 'annualRainwaterM3') => {
    if (mode !== 'play') return estimates[stages.length]![key]
    return stages.reduce(
      (v, s, i) =>
        v + (estimates[i + 1]![key] - estimates[i]![key]) * fraction(time, s.start, s.end),
      before[key],
    )
  }

  const metrics = [
    ['综合评分', 'score', '分'],
    ['预计年减碳', 'annualTotalCo2Kg', 'kg'],
    ['年发电量', 'annualSolarKwh', 'kWh'],
    ['年集雨量', 'annualRainwaterM3', 'm³'],
  ] as const

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    const block = (e: KeyboardEvent) => {
      if (e.key === 'Tab') return
      const state = renderStateRef.current
      if (
        e.key.startsWith('Arrow') &&
        e.target instanceof HTMLElement &&
        e.target.getAttribute('role') === 'slider'
      ) {
        e.preventDefault()
        setSlider((v) =>
          Math.min(98, Math.max(2, v + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -2 : 2))),
        )
      } else if (e.key === ' ' && state.mode === 'play') {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag !== 'BUTTON' && tag !== 'INPUT') {
          e.preventDefault()
          if (state.time === duration) {
            setTime(0)
            setPlaying(true)
            stage.current?.reset()
          } else {
            setPlaying((p) => !p)
          }
        }
      } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && state.mode === 'play') {
        const tag = (e.target as HTMLElement | null)?.tagName
        if (tag !== 'INPUT') {
          e.preventDefault()
          setPlaying(false)
          setTime((t) => Math.max(0, Math.min(duration, t + (e.key === 'ArrowLeft' ? -0.8 : 0.8))))
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        el.close()
      }
      e.stopPropagation()
    }
    window.addEventListener('keydown', block, true)
    return () => {
      window.removeEventListener('keydown', block, true)
      el.close()
    }
  }, [])

  useEffect(() => {
    let frame = 0
    let disposed = false
    setReady(false)
    setError('')
    setLoadProgress(0)
    const start = performance.now()
    function load() {
      if (disposed) return
      if (performance.now() - start < 180) {
        frame = requestAnimationFrame(load)
        return
      }
      try {
        stage.current = createStage(canvas.current!, list, changes, (loaded, total) => {
          if (disposed || total <= 0) return
          setLoadProgress(Math.min(99, Math.round((loaded / total) * 100)))
        })
        const current = stage.current
        void current.ready.then(() => {
          if (!disposed && stage.current === current) {
            setLoadProgress(100)
            setReady(true)
          }
        })
      } catch (e) {
        if (performance.now() - start < 8500) {
          frame = requestAnimationFrame(load)
          return
        }
        setError(e instanceof Error ? e.message : '模型加载失败')
      }
    }
    frame = requestAnimationFrame(load)
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      stage.current?.dispose()
      stage.current = null
    }
  }, [list, changes, reloadNonce])

  useEffect(() => {
    if (!ready || !playing || mode !== 'play') return
    let last = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(0.3, (now - last) / 1000))
      last = now
      setTime((t) => Math.min(duration, t + dt))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [ready, playing, mode])

  useEffect(() => {
    if (time === duration) setPlaying(false)
  }, [time])

  // Single stable RAF loop while ready — reads refs instead of restarting 60x/sec.
  useEffect(() => {
    if (!ready) return
    let frame = 0
    let active = true
    const draw = () => {
      if (!active) return
      const s = renderStateRef.current
      try {
        stage.current?.render(s.mode, s.time, s.slider, s.enabled)
      } catch (e) {
        setError(e instanceof Error ? e.message : '无法渲染三维模型')
        return
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      active = false
      cancelAnimationFrame(frame)
    }
  }, [ready])

  function replay() {
    setEnabled(new Set(options.map((s) => s.key)))
    stage.current?.reset()
    setTime(0)
    setPlaying(true)
    setMode('play')
  }

  function switchMode(next: ShowMode) {
    if (next === 'play') {
      replay()
      return
    }
    setMode(next)
    setPlaying(false)
    setSlider(50)
  }

  function still(after: boolean) {
    setPlaying(false)
    setMode('play')
    setEnabled(new Set(options.map((s) => s.key)))
    setTime(after ? duration : 0)
    stage.current?.reset()
  }

  function jumpToStage(targetTime: number) {
    setPlaying(false)
    setMode('play')
    setTime(targetTime)
    stage.current?.reset()
  }

  const stageName =
    time < 0.7
      ? '建筑全景'
      : time >= 8.4
        ? '改造成果'
        : (options.find((s) => time >= s.start && time < s.end)?.label ?? '方案全景')

  return createPortal(
    <dialog
      ref={dialog}
      onClose={(e) => {
        if (!e.currentTarget.open) close()
      }}
      aria-label="低碳改造演示"
      className="fixed inset-0 m-auto h-[94dvh] max-h-[100dvh] w-[96vw] max-w-[1660px] overflow-hidden rounded-2xl bg-white p-0 text-zinc-800 shadow-2xl backdrop:bg-zinc-950/50"
    >
      <div className="flex h-full flex-col text-sm">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-5 py-3">
          <div className="hidden lg:block">
            <strong className="text-base">
              {farm ? '北方农宅 · 写实改造预览' : '低碳改造演示'}
            </strong>
            <div className="text-xs text-zinc-500">
              {farm
                ? 'Poly Haven CC0 写实材质 · 指标按三维方案实时测算'
                : baseline
                  ? '本轮改造前后对比'
                  : '模拟基线 · 移除绿色构件对比'}
            </div>
          </div>

          <div className="flex items-center gap-0.5 rounded-xl bg-zinc-100 p-1">
            {farm && (
              <button
                type="button"
                aria-pressed={isBeforeStill}
                data-showcase-view="before"
                onClick={() => still(false)}
                className={
                  isBeforeStill
                    ? 'rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-zinc-950 shadow-xs transition-colors'
                    : 'rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900'
                }
              >
                改造前
              </button>
            )}
            {views.map(([id, label, Icon]) => {
              const pressed =
                id === 'play' ? mode === 'play' && !isBeforeStill && !isAfterStill : mode === id
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={pressed}
                  data-showcase-view={id}
                  onClick={() => {
                    if (id === 'play' && (mode !== 'play' || isBeforeStill || isAfterStill || !playing))
                      replay()
                    else if (id !== mode) switchMode(id)
                  }}
                  className={
                    pressed
                      ? 'flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-950 shadow-xs transition-colors md:px-3.5'
                      : 'flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 md:px-3.5'
                  }
                >
                  <Icon size={15} />
                  {label}
                </button>
              )
            })}
            {farm && (
              <button
                type="button"
                aria-pressed={isAfterStill}
                data-showcase-view="after"
                onClick={() => still(true)}
                className={
                  isAfterStill
                    ? 'rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-zinc-950 shadow-xs transition-colors'
                    : 'rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900'
                }
              >
                改造后
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {farm && ready && (
              <button
                type="button"
                data-showcase-lighting={lighting}
                disabled={lightingBusy}
                onClick={() => void toggleLighting()}
                title={lighting === 'daylight' ? '切换为晨曦暖光与廊灯效果' : '切回清朗日光天光'}
                className={
                  lighting === 'sunrise'
                    ? 'flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100/80 disabled:opacity-60'
                    : 'flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-60'
                }
              >
                {lighting === 'sunrise' ? <Sunrise size={15} /> : <Sun size={15} />}
                <span className="hidden sm:inline">
                  {lightingBusy ? '切换天光…' : lighting === 'sunrise' ? '晨曦暖光' : '清朗日光'}
                </span>
              </button>
            )}
            {farm && ready && (
              <button
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 disabled:opacity-50"
                type="button"
                disabled={exporting}
                onClick={saveHouse}
                title="导出包含材质贴图的标准 GLB 文件，可直接拖入 Blender 精修渲染"
              >
                <Download size={14} />
                <span>
                  {exporting
                    ? '导出中…'
                    : exportError || (exportAfter ? '导出写实 GLB' : '导出改前 GLB')}
                </span>
              </button>
            )}
            <button
              type="button"
              title="恢复默认视角"
              onClick={() => stage.current?.reset()}
              className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
            >
              <Scan size={16} />
              <span className="hidden md:inline">复位</span>
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="退出演示"
              className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
            >
              <X size={19} />
            </button>
          </div>
        </header>

        <div className="relative min-h-0 flex-1 bg-zinc-100">
          <canvas className="h-full w-full cursor-grab active:cursor-grabbing" ref={canvas} />
          {!ready || error ? (
            <div className="absolute inset-0 grid place-items-center bg-zinc-100/95">
              {error ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-6 py-5 text-center shadow-sm">
                  <p className="text-sm font-medium text-zinc-800">{error}</p>
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="rounded-lg bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                  >
                    重新加载预览
                  </button>
                </div>
              ) : (
                <div className="flex w-64 flex-col items-center gap-2.5">
                  <div className="flex w-full items-center justify-between text-xs text-zinc-600">
                    <span>{farm ? '正在加载写实材质与庭院模型…' : '正在准备三维场景…'}</span>
                    {farm && loadProgress > 0 && (
                      <span className="font-mono tabular-nums text-zinc-500">{loadProgress}%</span>
                    )}
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                      style={{ width: `${Math.max(12, loadProgress)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {mode === 'play' ? (
            <div className="pointer-events-none absolute left-5 top-5 flex items-center gap-2 rounded-full bg-zinc-900/80 px-4 py-1.5 text-xs text-white backdrop-blur-sm">
              <span className="font-medium text-emerald-300">
                {time === duration
                  ? '已完成'
                  : playing
                    ? '演示中'
                    : time === 0
                      ? '改造前'
                      : '已暂停'}
              </span>
              <span className="opacity-40">·</span>
              <span>{stageName}</span>
            </div>
          ) : (
            <>
              <span className="pointer-events-none absolute left-5 top-5 rounded-full bg-white/95 px-4 py-1.5 text-xs font-medium text-zinc-800 shadow-sm backdrop-blur-sm">
                {baseline ? '改造前' : '改造前基线'}
              </span>
              <span className="pointer-events-none absolute right-5 top-5 rounded-full bg-emerald-800/95 px-4 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur-sm">
                {enabled.size === options.length ? '改造后 · 零碳示范' : '单项预览'}
              </span>
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-md"
                style={{ left: mode === 'wipe' ? slider + '%' : '50%' }}
              >
                {mode === 'wipe' && (
                  <div
                    role="slider"
                    aria-label="对比位置"
                    aria-valuenow={slider}
                    aria-valuemin={2}
                    aria-valuemax={98}
                    tabIndex={0}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      e.currentTarget.focus()
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }}
                    onPointerMove={(e) => {
                      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                        const r = canvas.current!.getBoundingClientRect()
                        setSlider(
                          Math.max(
                            2,
                            Math.min(98, Math.round(((e.clientX - r.left) * 100) / r.width)),
                          ),
                        )
                      }
                    }}
                    className="pointer-events-auto absolute inset-y-0 flex w-10 -translate-x-1/2 cursor-ew-resize touch-none select-none items-center"
                  >
                    <span className="grid h-10 w-10 select-none place-items-center rounded-full bg-white text-xl shadow-lg ring-1 ring-black/5">
                      ↔
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/85 px-3.5 py-1 text-center text-xs text-zinc-700 shadow-xs backdrop-blur-sm">
            {mode === 'wipe'
              ? '拖动分界线对比 · 拖动旋转 · 滚轮缩放'
              : mode === 'split'
                ? '双屏同步 · 拖动旋转 · 滚轮缩放'
                : '空格播放/暂停 · 拖动旋转 · 滚轮缩放'}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-5 py-2.5">
          {mode === 'play' ? (
            <>
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
                onClick={() => (time === duration ? replay() : setPlaying(!playing))}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                {playing ? '暂停' : time === duration ? '重新播放' : time === 0 ? '播放' : '继续'}
              </button>
              <span className="font-mono text-xs tabular-nums text-zinc-600">
                {time.toFixed(1)} / {duration}s
              </span>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.01}
                value={time}
                aria-label="改造进度"
                className="mx-2 min-w-16 flex-1 cursor-pointer accent-emerald-700"
                onChange={(e) => {
                  setPlaying(false)
                  setTime(+e.target.value)
                  stage.current?.reset()
                }}
              />
              <div className="hidden items-center gap-1 xl:flex">
                {options.map((s) => {
                  const active = time >= s.start && time < s.end
                  const done = time >= s.end
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => jumpToStage(s.end)}
                      className={
                        active
                          ? 'rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-medium text-emerald-800'
                          : done
                            ? 'rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] text-zinc-700 hover:bg-zinc-200'
                            : 'rounded-full px-2.5 py-1 text-[11px] text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700'
                      }
                    >
                      {farm && s.key === 'passive' ? '立面与屋面' : s.label}
                    </button>
                  )
                })}
              </div>
              <button
                type="button"
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                onClick={() => {
                  setPlaying(false)
                  setTime(duration)
                  stage.current?.reset()
                }}
              >
                <SkipForward size={14} />
                跳过
              </button>
              <button
                type="button"
                className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                onClick={() => switchMode('wipe')}
              >
                卷帘对比
              </button>
            </>
          ) : (
            <>
              <span className="mr-1 text-xs text-zinc-500">单项开关（仅预览）</span>
              {options.map((s) => {
                const on = enabled.has(s.key)
                return (
                  <button
                    type="button"
                    key={s.key}
                    aria-pressed={on}
                    className={
                      on
                        ? 'rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100/70'
                        : 'rounded-full border border-zinc-200 px-3 py-1.5 text-xs text-zinc-500 transition-colors hover:border-zinc-300'
                    }
                    onClick={() =>
                      setEnabled((prev) => {
                        const next = new Set(prev)
                        if (!next.delete(s.key)) next.add(s.key)
                        return next
                      })
                    }
                  >
                    {on ? '✓ ' : ''}
                    {farm && s.key === 'passive' ? '立面与屋面' : s.label}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={replay}
                className="ml-auto flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              >
                <RotateCcw size={14} />
                重播动画
              </button>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-y-3 divide-x divide-zinc-200 py-3.5 md:grid-cols-4">
          {metrics.map(([label, key, unit]) => {
            const current = Math.round(value(key))
            const base = Math.round(before[key])
            const delta = current - base
            return (
              <div className="px-5" key={key}>
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  {label}
                  <span className="font-mono font-medium text-emerald-700 tabular-nums">
                    {delta > 0 ? '+' : ''}
                    {delta.toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="font-mono text-zinc-400">{base.toLocaleString()} →</span>
                  <strong className="font-mono text-xl text-zinc-950">
                    {current.toLocaleString()}
                  </strong>
                  <span className="text-xs text-zinc-500">{unit}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
