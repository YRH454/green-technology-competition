'use client'

import { Check, Copy, ExternalLink } from 'lucide-react'
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface SharePanelProps {
  sceneId: string
  anchorRef: RefObject<HTMLElement | null>
  onClose: () => void
}

const FIELD =
  'w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-zinc-800 text-xs outline-none focus:border-zinc-900 focus:bg-white'

const SMALL_BUTTON =
  'inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 font-medium text-xs text-zinc-700 transition-colors hover:bg-zinc-50'

async function readShared(sceneId: string): Promise<boolean> {
  const response = await fetch(`/api/scenes/${encodeURIComponent(sceneId)}/share`, {
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`share state ${response.status}`)
  const body = (await response.json()) as { shared: boolean }
  return body.shared
}

async function writeShared(sceneId: string, shared: boolean): Promise<boolean> {
  const response = await fetch(`/api/scenes/${encodeURIComponent(sceneId)}/share`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shared }),
  })
  if (!response.ok) throw new Error(`share update ${response.status}`)
  const body = (await response.json()) as { shared: boolean }
  return body.shared
}

export function SharePanel({ sceneId, anchorRef, onClose }: SharePanelProps) {
  const [shared, setShared] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hideControls, setHideControls] = useState(false)

  useEffect(() => {
    let cancelled = false
    readShared(sceneId)
      .then((value) => {
        if (!cancelled) setShared(value)
      })
      .catch(() => {
        if (cancelled) return
        setShared(false)
        setError('无法读取分享状态。')
      })
    return () => {
      cancelled = true
    }
  }, [sceneId])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (anchorRef.current?.contains(event.target as Node)) return
      onClose()
    }
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [anchorRef, onClose])

  const toggle = async () => {
    if (shared === null || saving) return
    const previous = shared
    const next = !previous
    setShared(next)
    setSaving(true)
    setError(null)
    try {
      setShared(await writeShared(sceneId, next))
    } catch {
      setShared(previous)
      setError(next ? '开启公开链接失败。' : '关闭公开链接失败。')
    } finally {
      setSaving(false)
    }
  }

  const embedUrl = `${window.location.origin}/embed/${sceneId}${hideControls ? '?ui=0' : ''}`
  const snippet = `<iframe src="${embedUrl}" width="800" height="500" style="border:0" allow="fullscreen" loading="lazy"></iframe>`

  return (
    <div
      aria-label="分享方案"
      className="absolute top-full right-0 z-50 mt-2 w-80 rounded-xl border border-zinc-200 bg-white p-4 text-zinc-950 shadow-xl"
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== 'Escape') event.stopPropagation()
      }}
      role="dialog"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-sm" id="share-public-link-label">
          开启公开只读链接
        </span>
        <Switch
          checked={shared === true}
          disabled={shared === null || saving}
          labelId="share-public-link-label"
          onClick={toggle}
        />
      </div>
      <p className="mt-1.5 text-xs text-zinc-500">
        获得链接的评委或团队成员可直接在线浏览 3D 模型（不可编辑）。
      </p>
      {error && <p className="mt-2 text-red-600 text-xs">{error}</p>}

      {shared && (
        <div className="mt-4 space-y-3 border-zinc-100 border-t pt-4">
          <div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-sm" id="share-hide-controls-label">
                纯净 3D 模式
              </span>
              <Switch
                checked={hideControls}
                labelId="share-hide-controls-label"
                onClick={() => setHideControls((value) => !value)}
              />
            </div>
            <p className="mt-1 text-xs text-zinc-500">隐藏顶部栏与工具栏，仅展示 3D 画面。</p>
          </div>
          <div>
            <span className="mb-1.5 block text-xs text-zinc-500">分享链接</span>
            <div className="flex items-center gap-1.5">
              <input
                aria-label="分享链接"
                className={FIELD}
                onFocus={(event) => event.currentTarget.select()}
                readOnly
                value={embedUrl}
              />
              <CopyButton text={embedUrl} />
            </div>
            <a
              className="mt-1.5 inline-flex items-center gap-1 text-xs text-zinc-500 transition-colors hover:text-zinc-950"
              href={embedUrl}
              rel="noopener"
              target="_blank"
            >
              <ExternalLink className="h-3 w-3" />
              新窗口预览
            </a>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs text-zinc-500">网页嵌入代码（iframe）</span>
              <CopyButton text={snippet} />
            </div>
            <textarea
              aria-label="嵌入代码"
              className={cn(FIELD, 'h-20 resize-none leading-relaxed')}
              onFocus={(event) => event.currentTarget.select()}
              readOnly
              value={snippet}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function Switch({
  checked,
  disabled,
  labelId,
  onClick,
}: {
  checked: boolean
  disabled?: boolean
  labelId: string
  onClick: () => void
}) {
  return (
    <button
      aria-checked={checked}
      aria-labelledby={labelId}
      className={cn(
        'inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-emerald-600' : 'bg-zinc-200',
      )}
      disabled={disabled}
      onClick={onClick}
      role="switch"
      type="button"
    >
      <span
        className={cn(
          'pointer-events-none block h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0',
        )}
      />
    </button>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      return
    }
    setCopied(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button className={SMALL_BUTTON} onClick={copy} type="button">
      {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
      {copied ? '已复制' : '复制'}
    </button>
  )
}
