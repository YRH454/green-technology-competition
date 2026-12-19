'use client'

import type { SceneGraph } from '@aedifex/editor'
import { Plus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'
import { PRIMARY_PILL } from './app-shell'

const EMPTY_GRAPH: SceneGraph = {
  nodes: {},
  rootNodeIds: [],
}

/**
 * Creates an empty project named after its number and opens it. The number
 * comes from the server-rendered list so it never collides with a project
 * that still exists.
 */
export function CreateProjectButton({ nextNumber }: { nextNumber: number }) {
  const router = useRouter()
  const [isCreating, setIsCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = useCallback(async () => {
    setIsCreating(true)
    setError(null)
    try {
      const response = await fetch('/api/scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `空白低碳方案 #${nextNumber}`, graph: EMPTY_GRAPH }),
      })
      if (!response.ok) {
        setError(`创建方案失败（${response.status}）`)
        return
      }
      const meta = (await response.json()) as { id: string }
      router.push(`/project/${meta.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建方案失败')
    } finally {
      setIsCreating(false)
    }
  }, [router, nextNumber])

  return (
    <div className="flex items-center gap-3">
      {error && <span className="text-destructive text-xs">{error}</span>}
      <button className={PRIMARY_PILL} disabled={isCreating} onClick={handleCreate} type="button">
        <Plus className="h-4 w-4" />
        {isCreating ? '创建中…' : '新建空白方案'}
      </button>
    </div>
  )
}
