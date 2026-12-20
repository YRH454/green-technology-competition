'use client'

import { useScene } from '@aedifex/core'
import {
  getHistoryCommandState,
  runRedo,
  runUndo,
  subscribeHistoryCommandState,
  useEditor,
  useSidebarStore,
} from '@aedifex/editor'
import { Bot, Eye, Leaf, Pencil, Redo2, Scan, Share2, Sparkles, Undo2, Zap } from 'lucide-react'
import Link from 'next/link'
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { resetEcoView } from '@/lib/eco-camera'
import { analyzeEcoScene, type EcoGrade } from '@/lib/eco-studio'
import { cn } from '@/lib/utils'
import { AedifexMark } from './app-shell'
import { SharePanel } from './share-panel'

interface EditorNavbarProps {
  sceneId: string
  name: string
  perfMode: 'fast' | 'quality'
  onTogglePerfMode: () => void
  onRename: (name: string) => Promise<void>
}

const PILL_TONES: Record<EcoGrade, string> = {
  'A+': 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/80',
  A: 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100/80',
  B: 'border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100/80',
  C: 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/80',
}

export function EditorNavbar({
  sceneId,
  name,
  perfMode,
  onTogglePerfMode,
  onRename,
}: EditorNavbarProps) {
  const [editing, setEditing] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const shareAnchorRef = useRef<HTMLDivElement>(null)
  const closeShare = useCallback(() => setShareOpen(false), [])
  const [draft, setDraft] = useState(name)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelledRef = useRef(false)

  const nodes = useScene((s) => s.nodes)
  const canUndo = useSyncExternalStore(subscribeHistoryCommandState, () => getHistoryCommandState().canUndo, () => false)
  const canRedo = useSyncExternalStore(subscribeHistoryCommandState, () => getHistoryCommandState().canRedo, () => false)
  const readOnly = useScene((s) => s.readOnly)
  const walking = useEditor((s) => s.isFirstPersonMode)
  const viewMode = useEditor((s) => s.viewMode)
  const ecoMetrics = useMemo(() => analyzeEcoScene(nodes), [nodes])

  useEffect(() => {
    if (!editing) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [editing])

  const startEditing = () => {
    cancelledRef.current = false
    setDraft(name)
    setEditing(true)
  }

  const commit = () => {
    setEditing(false)
    if (cancelledRef.current) return
    const trimmed = draft.trim()
    if (trimmed && trimmed !== name) void onRename(trimmed)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation()
    if (event.key === 'Enter') {
      event.preventDefault()
      inputRef.current?.blur()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      cancelledRef.current = true
      inputRef.current?.blur()
    }
  }

  const openPanel = (panelId: string) => {
    useEditor.getState().setActiveSidebarPanel(panelId)
    const sidebar = useSidebarStore.getState()
    if (sidebar.isCollapsed) {
      sidebar.setIsCollapsed(false)
      if (sidebar.width < 320) sidebar.setWidth(340)
    }
  }

  return (
    <nav className="flex h-12 shrink-0 items-center gap-2 border-zinc-200/90 border-b bg-white px-3 text-zinc-900">
      {/* Left: Back to workspace + Project title */}
      <div className="flex min-w-0 items-center gap-2">
        <Link
          aria-label="返回绿构工作台"
          className="flex h-8 items-center gap-2 rounded-lg px-1.5 text-xs text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-950"
          href="/"
          title="返回工作台"
        >
          <AedifexMark className="h-6 w-6" />
          <span className="hidden font-medium md:inline">工作台</span>
        </Link>

        <div className="h-4 w-px shrink-0 bg-zinc-200" />

        <div className="min-w-0 max-w-44 lg:max-w-72">
          {editing ? (
            <input
              aria-label="方案名称"
              className="h-7 w-full rounded-md border border-zinc-300 bg-zinc-50 px-2 font-medium text-sm text-zinc-950 outline-none focus:border-zinc-900 focus:bg-white"
              maxLength={200}
              onBlur={commit}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              ref={inputRef}
              value={draft}
            />
          ) : (
            <button
              className="group/title flex h-7 max-w-full items-center gap-1.5 rounded-md px-2 text-left transition-colors hover:bg-zinc-100"
              onClick={startEditing}
              title="点击重命名方案"
              type="button"
            >
              <span className="truncate font-medium text-sm text-zinc-900">{name}</span>
              <Pencil className="h-3 w-3 shrink-0 text-zinc-400 opacity-0 transition-opacity group-hover/title:opacity-100" />
            </button>
          )}
        </div>
      </div>

      {!walking && (
        <div className="flex shrink-0 items-center gap-0.5 border-zinc-200 border-l pl-2">
          <button
            aria-label="撤销"
            className="rounded-lg p-2 hover:bg-zinc-100 disabled:text-zinc-300 disabled:hover:bg-transparent"
            disabled={readOnly || !canUndo}
            onClick={runUndo}
            title="撤销 (Ctrl+Z)"
            type="button"
          >
            <Undo2 size={16} />
          </button>
          <button
            aria-label="重做"
            className="rounded-lg p-2 hover:bg-zinc-100 disabled:text-zinc-300 disabled:hover:bg-transparent"
            disabled={readOnly || !canRedo}
            onClick={runRedo}
            title="重做 (Ctrl+Shift+Z)"
            type="button"
          >
            <Redo2 size={16} />
          </button>
        </div>
      )}
      <div className="flex-1" />

      {/* Center-Right: Clean Zen Controls */}
      <div className="flex items-center gap-1.5">
        {/* Live Eco Rating Pill */}
        <button
          className={cn(
            'hidden items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium text-xs transition-colors md:flex',
            PILL_TONES[ecoMetrics.grade],
          )}
          data-eco-navbar-badge="true"
          onClick={() => openPanel('eco')}
          title="打开绿构评估与改造面板"
          type="button"
        >
          <Leaf className="h-3.5 w-3.5 shrink-0" />
          <span>绿构 {ecoMetrics.grade}</span>
          <span className="font-mono tabular-nums">{ecoMetrics.score}分</span>
          <span className="hidden opacity-40 xl:inline">·</span>
          <span className="hidden font-mono tabular-nums xl:inline">
            减碳{' '}
            {ecoMetrics.annualTotalCo2Kg >= 1000
              ? `${(ecoMetrics.annualTotalCo2Kg / 1000).toFixed(2)}t`
              : `${ecoMetrics.annualTotalCo2Kg}kg`}
          </span>
        </button>

        {/* 60FPS Fast Mode vs High Quality Switch */}
        <button
          className={cn(
            'flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium text-xs transition-colors',
            perfMode === 'fast'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/70'
              : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100',
          )}
          data-eco-perf-toggle="true"
          onClick={onTogglePerfMode}
          title={
            perfMode === 'fast'
              ? '开启实时阴影和后处理，切至高画质'
              : '关闭实时阴影和后处理，切至流畅模式'
          }
          type="button"
        >
          {perfMode === 'fast' ? (
            <>
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">流畅模式</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">高画质</span>
            </>
          )}
        </button>

        {!walking && viewMode !== '2d' && (
          <button
            className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 font-medium text-xs hover:bg-zinc-100"
            onClick={resetEcoView}
            aria-label="视角复位"
            title="将建筑重新居中"
            type="button"
          >
            <Scan size={15} />
            <span className="hidden lg:inline">视角复位</span>
          </button>
        )}

        {/* Quick Qwen AI Assistant Trigger */}
        <button
          className="hidden items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium text-xs text-zinc-700 transition-colors hover:bg-zinc-50 sm:flex"
          onClick={() => openPanel('ai')}
          title="打开通义千问 AI 绿色设计助手"
          type="button"
        >
          <Bot className="h-3.5 w-3.5 text-emerald-600" />
          <span>通义 AI</span>
        </button>

        <div className="mx-0.5 hidden h-4 w-px bg-zinc-200 sm:block" />

        <button
          className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-medium text-xs text-zinc-700 transition-colors hover:bg-zinc-50"
          onClick={() => useEditor.getState().setPreviewMode(true)}
          type="button"
        >
          <Eye className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">预览</span>
        </button>

        <div className="relative" ref={shareAnchorRef}>
          <button
            aria-expanded={shareOpen}
            className="flex items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 py-1 font-medium text-white text-xs transition-colors hover:bg-zinc-800"
            onClick={() => setShareOpen((open) => !open)}
            type="button"
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">分享</span>
          </button>
          {shareOpen && (
            <SharePanel anchorRef={shareAnchorRef} onClose={closeShare} sceneId={sceneId} />
          )}
        </div>
      </div>
    </nav>
  )
}
