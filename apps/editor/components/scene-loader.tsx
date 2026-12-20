'use client'

import { useScene } from '@aedifex/core'
import {
  applySceneGraphToEditor,
  Editor,
  ItemsPanel,
  registerSessionPointComments,
  type SceneGraph,
  type SidebarTab,
  type SnapshotCameraData,
  useEditor,
  useSidebarStore,
} from '@aedifex/editor'
import { AIChatPanel, abortActiveLoop } from '@aedifex/editor/components/ai'
import { AedifexWebXRButton } from '@aedifex/plugin-webxr/aedifex-editor'
import { useViewer } from '@aedifex/viewer'
import { Bot, Hammer, Layers, Leaf, Package, Palette, Settings } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { frameEcoScene, selectTopLevel } from '@/lib/eco-camera'
import { countGraphNodes, isEmptyGraphOverwrite } from '@/lib/empty-graph-guard'
import { useLocalArtifactStore } from '@/lib/local-artifact-store'
import { saveSceneCapture } from '@/lib/save-scene-capture'
import {
  isPendingSceneGraphEcho,
  type PersistedSceneGraph,
  sceneGraphSignature,
} from '@/lib/scene-signature'
import { useThumbnailAutosave } from '@/lib/use-thumbnail-autosave'
import { BuildTab } from './build-tab'
import { EcoStudioPanel } from './eco-studio-panel'
import { EditorNavbar } from './editor-navbar'
import { KitchenCommands } from './kitchen-browser'
import { PaintPanel } from './paint-panel'
import { EditorViewerToolbarLeft, EditorViewerToolbarRight } from './viewer-toolbar'
import { useWebXRFeature, useWebXRInstalled, WebXRFeatureRuntime } from './webxr-feature-gate'

export interface SceneMeta {
  id: string
  name: string
  projectId: string | null
  thumbnailUrl: string | null
  version: number
  createdAt: string
  updatedAt: string
  ownerId: string | null
  sizeBytes: number
  nodeCount: number
}

function EditorItemsPanel() {
  return <ItemsPanel showSourceFilter={false} showTagFilters={false} />
}

const SIDEBAR_TABS: (SidebarTab & { component: React.ComponentType })[] = [
  {
    id: 'eco',
    label: '绿构',
    component: EcoStudioPanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Leaf className="h-5 w-5 text-emerald-600" />,
    icon: <Leaf className="h-5 w-5 text-emerald-600" />,
  },
  {
    id: 'ai',
    label: 'AI',
    component: AIChatPanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Bot className="h-5 w-5" />,
    icon: <Bot className="h-5 w-5" />,
  },
  {
    id: 'site',
    label: '场景',
    component: () => null,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Layers className="h-5 w-5" />,
    icon: <Layers className="h-5 w-5" />,
  },
  {
    id: 'build',
    label: '建造',
    component: BuildTab,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Hammer className="h-5 w-5" />,
    icon: <Hammer className="h-5 w-5" />,
  },
  {
    id: 'paint',
    label: '材质',
    component: PaintPanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Palette className="h-5 w-5" />,
    icon: <Palette className="h-5 w-5" />,
  },
  {
    id: 'items',
    label: '物品',
    component: EditorItemsPanel,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Package className="h-5 w-5" />,
    icon: <Package className="h-5 w-5" />,
  },
  {
    id: 'settings',
    label: '导出与设置',
    component: () => null,
    mobileDefaultSnap: 0.5,
    mobileIcon: <Settings className="h-5 w-5" />,
    icon: <Settings className="h-5 w-5" />,
  },
]

interface SceneLoaderProps {
  initialScene: SceneGraph
  meta: SceneMeta
}

interface LiveSceneEvent {
  eventId: number
  sceneId: string
  version: number
  kind: string
  createdAt: string
  graph: PersistedSceneGraph
}

function isQualityRequested(searchParams: URLSearchParams): boolean {
  return searchParams.get('quality') === 'high'
}

export function SceneLoader(props: SceneLoaderProps) {
  const webXRInstalled = useWebXRInstalled()
  // Clean light studio theme — keep document.body clean without dark override
  useEffect(() => {
    document.body.classList.remove('dark')
  }, [])
  return (
    <WebXRFeatureRuntime enabled={webXRInstalled} key={props.meta.id}>
      <SceneEditor key={props.meta.id} {...props} />
    </WebXRFeatureRuntime>
  )
}

const SESSION_COMMENT_OPTIONS = { enrichedRegions: true, freeClick: true }

function SceneEditor({ initialScene, meta: initialMeta }: SceneLoaderProps) {
  const searchParams = useSearchParams()
  // Default to fast 60 FPS mode (skips 14-RT outline + SSGI post-FX & heavy shadow maps)
  const [perfMode, setPerfMode] = useState<'fast' | 'quality'>(() =>
    isQualityRequested(searchParams) ? 'quality' : 'fast',
  )

  useEffect(() => () => abortActiveLoop(), [])

  // Sync viewer rendering quality whenever perfMode switches
  useEffect(() => {
    const viewer = useViewer.getState()
    if (perfMode === 'fast') {
      viewer.setShadows(false)
      viewer.setShading('solid')
      viewer.setEdges('off')
    } else {
      viewer.setShadows(true)
      viewer.setShading('solid')
      viewer.setEdges('soft')
    }
  }, [perfMode])

  const [loading, setLoading] = useState(true)
  const siteId = useScene((state) => state.rootNodeIds[0])
  const levelMode = useViewer((state) => state.levelMode)
  const walking = useEditor((state) => state.isFirstPersonMode)
  useEffect(() => {
    const editor = useEditor.getState()
    editor.setActiveSidebarPanel('eco')
    editor.setViewMode('3d')
    useViewer.getState().setLevelMode('stacked')
  }, [])

  useLayoutEffect(() => {
    if (!siteId || siteId !== initialScene?.rootNodeIds[0]) return
    const site = useScene.getState().nodes[siteId]
    if (site?.type !== 'site' || !site.camera) return
    // Site editing pins the viewer to the ground floor, hiding the roof on first visit.
    useEditor.getState().setPhase('building')
    selectTopLevel()
  }, [siteId, initialScene])

  useEffect(() => {
    if (loading) return
    const frame = requestAnimationFrame(frameEcoScene)
    return () => cancelAnimationFrame(frame)
  }, [loading, levelMode])

  useEffect(() => {
    if (!walking) return
    const sidebar = useSidebarStore.getState()
    const wasCollapsed = sidebar.isCollapsed
    sidebar.setIsCollapsed(true)
    return () => sidebar.setIsCollapsed(wasCollapsed)
  }, [walking])

  const projectId = initialMeta.id
  useEffect(
    () => registerSessionPointComments({ projectId, allowEnrichedRegions: true }),
    [projectId],
  )

  const [renamedTo, setRenamedTo] = useState<string | null>(null)
  const meta = useMemo(
    () => (renamedTo === null ? initialMeta : { ...initialMeta, name: renamedTo }),
    [initialMeta, renamedTo],
  )
  const vr = useWebXRFeature()
  useLocalArtifactStore()
  useThumbnailAutosave({ sceneId: meta.id, enabled: true })
  const router = useRouter()
  const versionRef = useRef(meta.version)
  const serverNodeCountRef = useRef(meta.nodeCount)
  const lastRemoteGraphJsonRef = useRef<string | null>(null)
  const pendingGraphSignaturesRef = useRef(new Set<string>())
  const suppressRemoteSaveUntilRef = useRef(0)
  const [conflict, setConflict] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const handleLoad = useCallback(async () => initialScene, [initialScene])

  const handleRename = useCallback(
    async (name: string) => {
      try {
        const response = await fetch(`/api/scenes/${meta.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            'If-Match': String(versionRef.current),
          },
          body: JSON.stringify({ name }),
        })
        if (response.status === 409) {
          setConflict(true)
          return
        }
        if (!response.ok) {
          setSaveError(`重命名失败（HTTP ${response.status}）`)
          return
        }
        const next = (await response.json()) as SceneMeta
        versionRef.current = next.version
        setRenamedTo(next.name)
        setSaveError(null)
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : '重命名失败')
      }
    },
    [meta.id],
  )

  const handleSave = useCallback(
    async (graph: SceneGraph, options?: { keepalive?: boolean }) => {
      const graphJson = sceneGraphSignature(graph)
      const isRecentRemoteApply = Date.now() < suppressRemoteSaveUntilRef.current
      if (lastRemoteGraphJsonRef.current === graphJson) {
        lastRemoteGraphJsonRef.current = null
        suppressRemoteSaveUntilRef.current = 0
        return
      }
      if (isRecentRemoteApply) return

      const outgoingNodeCount = countGraphNodes(graph)
      if (isEmptyGraphOverwrite(outgoingNodeCount, serverNodeCountRef.current)) {
        setSaveError('已拦截空场景覆盖，避免误删方案数据')
        return
      }

      pendingGraphSignaturesRef.current.add(graphJson)
      try {
        const response = await fetch(`/api/scenes/${meta.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'If-Match': String(versionRef.current),
          },
          body: JSON.stringify({ name: meta.name, graph }),
          keepalive: options?.keepalive,
        })

        if (response.status === 409) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null
          if (body?.error === 'empty_graph_rejected') {
            setSaveError('已拦截空场景覆盖')
            return
          }
          setConflict(true)
          return
        }

        if (!response.ok) {
          setSaveError(`保存失败（HTTP ${response.status}）`)
          return
        }

        const next = (await response.json()) as SceneMeta
        if (next.version >= versionRef.current) {
          versionRef.current = next.version
          serverNodeCountRef.current = next.nodeCount
        }
        setSaveError(null)
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : '保存失败')
      } finally {
        pendingGraphSignaturesRef.current.delete(graphJson)
      }
    },
    [meta.id, meta.name],
  )

  useEffect(() => {
    const source = new EventSource(`/api/scenes/${meta.id}/events`)

    source.addEventListener('scene', (event) => {
      let payload: LiveSceneEvent
      try {
        payload = JSON.parse((event as MessageEvent<string>).data) as LiveSceneEvent
      } catch {
        return
      }
      if (payload.sceneId !== meta.id) return
      if (payload.version <= versionRef.current) return

      versionRef.current = payload.version
      serverNodeCountRef.current = countGraphNodes(payload.graph)
      const signature = sceneGraphSignature(payload.graph)
      if (isPendingSceneGraphEcho(payload.graph, pendingGraphSignaturesRef.current)) return
      lastRemoteGraphJsonRef.current = signature
      suppressRemoteSaveUntilRef.current = Date.now() + 2500
      applySceneGraphToEditor(payload.graph)
      setConflict(false)
      setSaveError(null)
    })

    source.addEventListener('error', () => {
      if (source.readyState === EventSource.CLOSED) {
        setSaveError('实时同步连接已断开')
      }
    })

    return () => source.close()
  }, [meta.id])

  const handleThumb = useCallback(
    (blob: Blob, cameraData: SnapshotCameraData) =>
      saveSceneCapture({ blob, cameraData, sceneId: meta.id, sceneName: meta.name }),
    [meta.id, meta.name],
  )

  return (
    <div className="ecospace-editor relative h-screen w-screen bg-zinc-50 text-zinc-950 [color-scheme:light]">
      {conflict && (
        <div className="pointer-events-auto absolute top-14 left-1/2 z-50 w-full max-w-md -translate-x-1/2 rounded-xl border border-zinc-200 bg-white p-4 text-zinc-950 shadow-xl">
          <h2 className="font-semibold text-sm">检测到其他窗口已保存更新，是否刷新？</h2>
          <p className="mt-1 text-xs text-zinc-500">
            当前修改尚未保存，刷新页面以载入最新版本。
          </p>
          <div className="mt-3 flex items-center gap-2">
            <button
              className="rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white text-xs hover:bg-zinc-800"
              onClick={() => router.refresh()}
              type="button"
            >
              刷新载入
            </button>
            <button
              className="rounded-lg border border-zinc-200 px-3 py-1.5 font-medium text-xs hover:bg-zinc-50"
              onClick={() => setConflict(false)}
              type="button"
            >
              忽略
            </button>
          </div>
        </div>
      )}
      {saveError && !conflict && (
        <div className="pointer-events-auto absolute top-14 left-1/2 z-50 w-full max-w-md -translate-x-1/2 rounded-xl border border-red-200 bg-white px-4 py-2 text-center shadow-lg">
          <p className="font-medium text-red-600 text-xs">{saveError}</p>
        </div>
      )}
      <KitchenCommands />
      <Editor
        disablePostFx={perfMode === 'fast'}
        immersive={vr?.session ? vr.immersive : undefined}
        layoutVersion="v2"
        navbarSlot={
          <EditorNavbar
            name={meta.name}
            onRename={handleRename}
            onTogglePerfMode={() => setPerfMode((m) => (m === 'fast' ? 'quality' : 'fast'))}
            perfMode={perfMode}
            sceneId={meta.id}
          />
        }
        onLoad={handleLoad}
        onLoaderChange={setLoading}
        onSave={handleSave}
        onThumbnailCapture={handleThumb}
        pointAsk={SESSION_COMMENT_OPTIONS}
        projectId={meta.id}
        projectName={meta.name}
        sidebarTabs={SIDEBAR_TABS}
        viewerToolbarLeft={<EditorViewerToolbarLeft />}
        viewerToolbarRight={
          <EditorViewerToolbarRight
            vrButton={
              vr ? (
                <AedifexWebXRButton
                  className="flex h-8 w-8 items-center justify-center text-zinc-500 hover:bg-zinc-100 disabled:opacity-50"
                  feature={vr}
                />
              ) : null
            }
            vrLabel="进入 VR"
          />
        }
      />
    </div>
  )
}
