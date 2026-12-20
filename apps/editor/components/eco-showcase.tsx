'use client'

import { type AnyNode } from '@aedifex/core'
import {
  Columns2,
  Film,
  Pause,
  Play,
  RotateCcw,
  Scan,
  SkipForward,
  SplitSquareHorizontal,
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
import { isFarmhouse } from '@/lib/farm-courtyard'
import { analyzeEcoScene, type RetrofitKind } from '@/lib/eco-studio'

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
  const [mode, setMode] = useState(initial)
  const [time, setTime] = useState(stillView ? duration : 0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  async function saveHouse() {
    if (!stage.current || exporting) return
    setExporting(true)
    setExportError('')
    try {
      const blob = await stage.current.exportHouse(time === duration)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = time === duration ? 'EcoSpace-Farm-After.glb' : 'EcoSpace-Farm-Before.glb'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch {
      setExportError('导出失败，请重试')
    } finally {
      setExporting(false)
    }
  }
  const [slider, setSlider] = useState(50)
  const [playing, setPlaying] = useState(initial === 'play' && !stillView)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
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
      if (
        e.key.startsWith('Arrow') &&
        e.target instanceof HTMLElement &&
        e.target.getAttribute('role') === 'slider'
      ) {
        e.preventDefault()
        setSlider((v) =>
          Math.min(98, Math.max(2, v + (['ArrowLeft', 'ArrowDown'].includes(e.key) ? -2 : 2))),
        )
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
    const start = performance.now()
    function load() {
      if (performance.now() - start < 650) {
        frame = requestAnimationFrame(load)
        return
      }
      try {
        stage.current = createStage(canvas.current!, list, changes)
        const current = stage.current
        void current.ready.then(() => {
          if (stage.current === current) setReady(true)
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
      cancelAnimationFrame(frame)
      stage.current?.dispose()
      stage.current = null
    }
  }, [list, changes])
  useEffect(() => {
    if (!ready || !playing || mode !== 'play') return
    let last = performance.now(),
      frame = 0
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
  useEffect(() => {
    if (!ready) return
    let frame = 0
    const draw = () => {
      try {
        stage.current?.render(mode, time, slider, enabled)
      } catch (e) {
        setError(e instanceof Error ? e.message : '无法渲染三维模型')
        return
      }
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [ready, mode, time, slider, enabled])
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
              {farm ? '北方农宅 · 建筑效果预览' : '低碳改造演示'}
            </strong>
            <div className="text-xs text-zinc-500">
              {farm
                ? '立面为效果示意 · 指标按原方案估算'
                : baseline
                  ? '本轮改造前后'
                  : '模拟基线 · 移除绿色构件'}{' '}
            </div>
          </div>
          <div className="flex rounded-xl bg-zinc-100 p-1">
            {farm && (
              <button
                type="button"
                onClick={() => still(false)}
                className="rounded-lg px-3 py-2 text-xs hover:bg-white"
              >
                改造前
              </button>
            )}
            {views.map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => {
                  if (id === 'play' && mode === 'play' && !playing) replay()
                  else if (id !== mode) switchMode(id)
                }}
                className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs text-zinc-500 aria-pressed:bg-white aria-pressed:text-zinc-900 aria-pressed:shadow-sm md:px-4 md:text-sm"
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
            {farm && (
              <button
                type="button"
                onClick={() => still(true)}
                className="rounded-lg px-3 py-2 text-xs hover:bg-white"
              >
                改造后
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {farm && ready && !playing && mode === 'play' && (time === duration || time === 0) && (
              <button
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs hover:bg-zinc-100"
                type="button"
                disabled={exporting}
                onClick={saveHouse}
              >
                {exporting ? '导出中…' : exportError || '导出 GLB'}
              </button>
            )}
            <button
              type="button"
              title="恢复默认视角"
              onClick={() => stage.current?.reset()}
              className="flex items-center gap-1 rounded-lg px-2 py-2 hover:bg-zinc-100"
            >
              <Scan size={17} />
              <span className="hidden md:inline">复位</span>
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="退出演示"
              className="rounded-lg p-2 hover:bg-zinc-100"
            >
              <X size={19} />
            </button>
          </div>
        </header>
        <div className="relative min-h-0 flex-1 bg-zinc-100">
          <canvas className="h-full w-full cursor-grab active:cursor-grabbing" ref={canvas} />
          {!ready || error ? (
            <div className="absolute inset-0 grid place-items-center bg-zinc-100">
              {error || '正在准备三维场景…'}
            </div>
          ) : null}
          {mode === 'play' ? (
            <div className="pointer-events-none absolute left-5 top-5 rounded-full bg-zinc-900/80 px-4 py-2 text-xs text-white">
              <span className="mr-2 text-emerald-300">
                {time === duration
                  ? '已完成'
                  : playing
                    ? '演示中'
                    : time === 0
                      ? '改造前'
                      : '已暂停'}
              </span>
              {stageName}
            </div>
          ) : (
            <>
              <span className="pointer-events-none absolute left-5 top-5 rounded-full bg-white/95 px-4 py-1.5 text-xs shadow-sm">
                {baseline ? '改造前' : '模拟改造前'}
              </span>
              <span className="pointer-events-none absolute right-5 top-5 rounded-full bg-emerald-800 px-4 py-1.5 text-xs text-white">
                {enabled.size === options.length ? '改造后' : '单项预览'}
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
                    className="pointer-events-auto absolute inset-y-0 select-none flex w-10 -translate-x-1/2 cursor-ew-resize touch-none items-center"
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-xl shadow-lg select-none">
                      ↔
                    </span>
                  </div>
                )}
              </div>
            </>
          )}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/85 px-3 py-1 text-center text-xs text-zinc-700">
            {mode === 'wipe' ? '拖动分界线对比 · ' : mode === 'split' ? '双屏同步 · ' : ''}拖动旋转
            · 滚轮缩放
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-5 py-3">
          {mode === 'play' ? (
            <>
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-white"
                onClick={() => (time === duration ? replay() : setPlaying(!playing))}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
                {playing ? '暂停' : time === duration ? '重新播放' : time === 0 ? '播放' : '继续'}
              </button>
              <span className="text-xs tabular-nums">
                {time.toFixed(1)} / {duration} 秒
              </span>
              <input
                type="range"
                min={0}
                max={duration}
                step={0.01}
                value={time}
                aria-label="改造进度"
                className="mx-3 min-w-16 flex-1 cursor-pointer accent-emerald-700"
                onChange={(e) => {
                  setPlaying(false)
                  setTime(+e.target.value)
                  stage.current?.reset()
                }}
              />
              <button
                type="button"
                className="flex items-center gap-1 rounded-lg px-2 py-2 hover:bg-zinc-100"
                onClick={() => {
                  setPlaying(false)
                  setTime(duration)
                  stage.current?.reset()
                }}
              >
                <SkipForward size={15} />
                跳过
              </button>
              <button
                type="button"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-white"
                onClick={() => switchMode('wipe')}
              >
                对比前后
              </button>
            </>
          ) : (
            <>
              <span className="mr-2 text-xs text-zinc-500">仅影响预览</span>
              {options.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  aria-pressed={enabled.has(s.key)}
                  className="rounded-full border border-zinc-200 px-3 py-2 text-xs text-zinc-500 aria-pressed:border-emerald-200 aria-pressed:bg-emerald-50 aria-pressed:text-emerald-800"
                  onClick={() =>
                    setEnabled((prev) => {
                      const next = new Set(prev)
                      if (!next.delete(s.key)) next.add(s.key)
                      return next
                    })
                  }
                >
                  {enabled.has(s.key) ? '✓ ' : ''}
                  {farm && s.key === 'passive' ? '立面与屋面' : s.label}
                </button>
              ))}
              <button
                type="button"
                onClick={replay}
                className="ml-auto flex items-center gap-1 rounded-lg p-2 hover:bg-zinc-100"
              >
                <RotateCcw size={15} />
                重播
              </button>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-y-3 divide-x divide-zinc-200 py-4 md:grid-cols-4">
          {metrics.map(([label, key, unit]) => {
            const current = Math.round(value(key)),
              base = Math.round(before[key]),
              delta = current - base
            return (
              <div className="px-5" key={key}>
                <div className="flex items-center justify-between text-xs text-zinc-500">
                  {label}
                  <span className="text-emerald-700">
                    {delta > 0 ? '+' : ''}
                    {delta.toLocaleString()}
                  </span>
                </div>
                <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                  <span className="text-zinc-400">{base.toLocaleString()} →</span>
                  <strong className="text-xl">{current.toLocaleString()}</strong>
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
