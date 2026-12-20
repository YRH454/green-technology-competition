import {
  type AnyNode,
  type AnyNodeId,
  emitter,
  EXPLODED_GAP,
  findLevelAncestorId,
  type LevelNode,
  sceneRegistry,
  useScene,
} from '@aedifex/core'
import { frameViewerNode, useEditor } from '@aedifex/editor'
import { useViewer } from '@aedifex/viewer'

export function focusComponent(node: AnyNode) {
  const { nodes } = useScene.getState()
  const levelId = findLevelAncestorId(node.id, nodes) as LevelNode['id'] | null
  useViewer.getState().setSelection({
    ...(levelId ? { levelId } : {}),
    selectedIds: [node.id],
    zoneId: null,
  })
  frameViewerNode(node.id, { nodes, objectFor: (id) => sceneRegistry.nodes.get(id as AnyNodeId) })
}

export function selectTopLevel() {
  const { selection, setSelection } = useViewer.getState()
  const levels = Object.values(useScene.getState().nodes)
    .filter((node) => node.type === 'level')
    .filter((node) => !selection.buildingId || node.parentId === selection.buildingId)
  const top = levels.sort((a, b) => b.level - a.level)[0]
  if (top) setSelection({ levelId: top.id, selectedIds: [], zoneId: null })
}

export function resetEcoView() {
  selectTopLevel()
  // Frame after the editor has moved its orbit pivot to the selected floor.
  requestAnimationFrame(frameEcoScene)
}

export function frameEcoScene() {
  const editor = useEditor.getState()
  if (editor.isFirstPersonMode || editor.isPreviewMode) return
  const { nodes } = useScene.getState()
  const list = Object.values(nodes)
  const site = list.find((node) => node.type === 'site')
  const camera = site?.camera
  const viewer = useViewer.getState()
  if (!camera || viewer.cameraMode === 'orthographic') {
    const building = viewer.selection.buildingId ?? list.find((node) => node.type === 'building')?.id
    if (building) {
      frameViewerNode(building, {
        nodes,
        objectFor: (id) => sceneRegistry.nodes.get(id as AnyNodeId),
      })
    }
    return
  }

  const viewport = document.querySelector('[data-aedifex-viewer-3d]')
  if (!viewport?.clientWidth || !viewport.clientHeight) return
  const aspect = viewport.clientWidth / viewport.clientHeight
  const floors = list.filter((node) => node.type === 'level')
  const extra = viewer.levelMode === 'exploded'
    ? Math.max(0, ...floors.map((level) => level.level)) * EXPLODED_GAP
    : 0
  const [x, y, z] = camera.target
  const [px, py, pz] = camera.position
  const scale = Math.max(1, 1 / aspect) * (1 + extra / 36)
  // Keep the near edge of the garden above the floating editing tools.
  const aimY = y + extra * 0.45 - 1.95
  emitter.emit('camera-controls:frame', {
    bounds: null,
    pose: {
      target: [x, aimY, z],
      position: [x + (px - x) * scale, aimY + (py - y) * scale, z + (pz - z) * scale],
    },
  })
}
