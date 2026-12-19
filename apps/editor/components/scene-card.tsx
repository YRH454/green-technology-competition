'use client'

import { Box, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { PRIMARY_PILL, SECONDARY_PILL } from './app-shell'

export interface SceneCardData {
  id: string
  name: string
  version: number
  nodeCount: number
  thumbnailUrl: string | null
  updatedAt: string
  updatedLabel: string
}

type Dialog = 'rename' | 'delete' | null

function fallbackPresetThumb(name: string): string | null {
  if (name.includes('双层') || name.includes('社区')) return '/presets/eco-community-2f.png'
  if (name.includes('零碳') || name.includes('农家小院')) return '/presets/rural-zero-carbon.png'
  if (name.includes('老旧') || name.includes('基线')) return '/presets/baseline-retrofit.png'
  return null
}

export function SceneCard({ scene }: { scene: SceneCardData }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [thumbnailFailed, setThumbnailFailed] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const resolvedThumb = (!thumbnailFailed && scene.thumbnailUrl) || fallbackPresetThumb(scene.name)

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  const openDialog = (next: Dialog) => {
    setMenuOpen(false)
    setDialog(next)
  }

  return (
    <li className="group relative">
      <Link
        className="block overflow-hidden rounded-xl border border-zinc-200/90 bg-white transition-all hover:border-zinc-300 hover:shadow-sm"
        href={`/project/${scene.id}`}
      >
        <div className="flex aspect-video items-center justify-center overflow-hidden border-zinc-100 border-b bg-zinc-100/80">
          {resolvedThumb ? (
            <img
              alt={scene.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              onError={() => setThumbnailFailed(true)}
              ref={(img) => {
                if (img?.complete && img.naturalWidth === 0) setThumbnailFailed(true)
              }}
              src={resolvedThumb}
            />
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-zinc-400">
              <Box className="h-6 w-6 stroke-[1.5]" />
              <span className="text-[11px]">3D 建筑方案</span>
            </div>
          )}
        </div>
        <div className="p-3">
          <h3 className="truncate pr-7 font-medium text-sm text-zinc-900">{scene.name}</h3>
          <p className="mt-1 text-xs text-zinc-500">
            {scene.nodeCount} 个构件 · <time dateTime={scene.updatedAt}>{scene.updatedLabel}</time>
          </p>
        </div>
      </Link>

      <div className="absolute right-2.5 bottom-2.5" ref={menuRef}>
        <button
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label={`操作 ${scene.name}`}
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900',
            menuOpen && 'bg-zinc-100 text-zinc-900',
          )}
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
        {menuOpen && (
          <div
            className="absolute right-0 bottom-9 z-10 min-w-32 rounded-xl border border-zinc-200 bg-white p-1 text-sm shadow-lg"
            role="menu"
          >
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-zinc-700 hover:bg-zinc-100"
              onClick={() => openDialog('rename')}
              role="menuitem"
              type="button"
            >
              <Pencil className="h-3.5 w-3.5 text-zinc-400" />
              重命名
            </button>
            <button
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-red-600 hover:bg-red-50"
              onClick={() => openDialog('delete')}
              role="menuitem"
              type="button"
            >
              <Trash2 className="h-3.5 w-3.5" />
              删除方案
            </button>
          </div>
        )}
      </div>

      {dialog === 'rename' && <RenameDialog onClose={() => setDialog(null)} scene={scene} />}
      {dialog === 'delete' && <DeleteDialog onClose={() => setDialog(null)} scene={scene} />}
    </li>
  )
}

const CONFLICT_MESSAGE = '该方案已被其他窗口更新，请刷新页面后重试。'

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const handleClose = () => onCloseRef.current()
    dialog.addEventListener('close', handleClose)
    if (!dialog.open) dialog.showModal()
    return () => dialog.removeEventListener('close', handleClose)
  }, [])
  return ref
}

function ModalFrame({
  children,
  dialogRef,
  title,
}: {
  children: React.ReactNode
  dialogRef: React.RefObject<HTMLDialogElement | null>
  title: string
}) {
  return (
    <dialog
      className="m-auto w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-950 shadow-xl backdrop:bg-black/30"
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
      ref={dialogRef}
    >
      <h2 className="font-semibold text-base">{title}</h2>
      {children}
    </dialog>
  )
}

function RenameDialog({ scene, onClose }: { scene: SceneCardData; onClose: () => void }) {
  const router = useRouter()
  const dialogRef = useModal(onClose)
  const [name, setName] = useState(scene.name)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || trimmed === scene.name) {
      dialogRef.current?.close()
      return
    }
    setPending(true)
    setError(null)
    try {
      const response = await fetch(`/api/scenes/${scene.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'If-Match': `"${scene.version}"` },
        body: JSON.stringify({ name: trimmed }),
      })
      if (response.status === 409) {
        setError(CONFLICT_MESSAGE)
        return
      }
      if (!response.ok) {
        setError(`重命名失败（${response.status}）`)
        return
      }
      dialogRef.current?.close()
      router.refresh()
    } catch {
      setError('无法连接到本地服务。')
    } finally {
      setPending(false)
    }
  }

  return (
    <ModalFrame dialogRef={dialogRef} title="重命名方案">
      <form className="mt-4 flex flex-col gap-3" onSubmit={handleSubmit}>
        <input
          aria-label="方案名称"
          // biome-ignore lint/a11y/noAutofocus: dialog purpose
          autoFocus
          className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-zinc-900 focus:bg-white"
          maxLength={200}
          onChange={(event) => setName(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          required
          value={name}
        />
        {error && <p className="text-red-600 text-xs">{error}</p>}
        <div className="mt-1 flex justify-end gap-2">
          <button
            className={SECONDARY_PILL}
            onClick={() => dialogRef.current?.close()}
            type="button"
          >
            取消
          </button>
          <button className={PRIMARY_PILL} disabled={pending || !name.trim()} type="submit">
            {pending ? '保存中…' : '保存'}
          </button>
        </div>
      </form>
    </ModalFrame>
  )
}

function DeleteDialog({ scene, onClose }: { scene: SceneCardData; onClose: () => void }) {
  const router = useRouter()
  const dialogRef = useModal(onClose)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleDelete() {
    setPending(true)
    setError(null)
    try {
      const response = await fetch(`/api/scenes/${scene.id}`, {
        method: 'DELETE',
        headers: { 'If-Match': `"${scene.version}"` },
      })
      if (response.status === 409) {
        setError(CONFLICT_MESSAGE)
        return
      }
      if (!response.ok && response.status !== 404) {
        setError(`删除失败（${response.status}）`)
        return
      }
      dialogRef.current?.close()
      router.refresh()
    } catch {
      setError('无法连接到本地服务。')
    } finally {
      setPending(false)
    }
  }

  return (
    <ModalFrame dialogRef={dialogRef} title="确认删除方案？">
      <p className="mt-2 text-sm text-zinc-600">
        “{scene.name}”及其包含的全部 3D 构件将被永久移除。
      </p>
      {error && <p className="mt-3 text-red-600 text-xs">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className={SECONDARY_PILL} onClick={() => dialogRef.current?.close()} type="button">
          取消
        </button>
        <button
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-3.5 py-1.5 font-medium text-sm text-white transition-colors hover:bg-red-700 disabled:opacity-50"
          disabled={pending}
          onClick={handleDelete}
          type="button"
        >
          {pending ? '删除中…' : '确认删除'}
        </button>
      </div>
    </ModalFrame>
  )
}
