import { type AnyNode, sceneRegistry } from '@aedifex/core'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { RetrofitKind } from './eco-studio'

export const stages = [
  { key: 'solar', label: '光伏阵列', start: 0.7, end: 3.4 },
  { key: 'passive', label: '屋面排水与通风', start: 3.4, end: 4.9 },
  { key: 'garden', label: '海绵庭院', start: 4.9, end: 6.6 },
  { key: 'trees', label: '庭院树木', start: 6.6, end: 8.4 },
] as const
export const duration = 11
export type ShowMode = 'play' | 'wipe' | 'split'
export const fraction = (time: number, start: number, end: number) =>
  Math.min(1, Math.max(0, (time - start) / (end - start)))

export function category(type: string): RetrofitKind | undefined {
  if (type === 'solar-panel') return 'solar'
  if (['gutter', 'ridge-vent', 'skylight'].includes(type)) return 'passive'
  if (type === 'trees:tree') return 'trees'
  if (['trees:lawn', 'trees:planting', 'trees:hedge'].includes(type)) return 'garden'
}

export function createStage(canvas: HTMLCanvasElement, nodes: AnyNode[], changes: Set<string>) {
  const root = nodes.map((n) => sceneRegistry.nodes.get(n.id)).find((o) => o?.parent)
  if (!root) throw Error('请在三维视图加载完成后重试')
  let source: T.Object3D = root
  while (source.parent) source = source.parent
  const owners = new Map<T.Object3D, AnyNode>()
  for (const n of nodes) {
    const obj = sceneRegistry.nodes.get(n.id)
    if (obj) owners.set(obj, n)
  }
  const trees = nodes.filter((n) => String(n.type) === 'trees:tree')
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(39, 1, 0.1, 500)
  const bounds = new T.Box3()
  const materials = new Map<T.Material, T.MeshStandardMaterial>()
  const moving: {
    mesh: T.Mesh
    kind: RetrofitKind
    scale: T.Vector3
    delay: number
    groups?: number[]
    count: number
  }[] = []
  const covers: T.Mesh[] = []
  const coverMaterial = new T.MeshStandardMaterial({ color: 0x525251 })
  const geometryCopies: T.BufferGeometry[] = []
  let solarCount = 0
  const materialFor = (raw: T.Material) => {
    const old = materials.get(raw)
    if (old) return old
    const base = raw as T.MeshStandardMaterial
    const mat = new T.MeshStandardMaterial({
      color: base.color ?? 0xffffff,
      map: base.map ?? null,
      alphaTest: base.alphaTest,
      opacity: base.opacity,
      transparent: base.transparent,
      vertexColors: base.vertexColors,
      side: T.DoubleSide,
      roughness: 0.87,
    })
    materials.set(raw, mat)
    return mat
  }
  // Copy world transforms into a private scene. The editable graph and its undo stack stay untouched.
  source.updateMatrixWorld(true)
  source.traverseVisible((obj) => {
    const src = obj as T.Mesh
    if (!src.isMesh || !src.geometry?.attributes.position || src.userData.siteGround) return
    const mats = Array.isArray(src.material) ? src.material : [src.material]
    if (mats.every((m) => !m.visible || m.opacity === 0 || !m.colorWrite)) return
    let owner: AnyNode | undefined
    for (let parent: T.Object3D | null = obj; parent && !owner; parent = parent.parent)
      owner = owners.get(parent)
    const name = src.name
    const batch = src as T.InstancedMesh
    const treeBatch =
      batch.isInstancedMesh && trees.length && !name && mats[0]?.type === 'MeshStandardNodeMaterial'
    const garden = /^(lawn-|planting-|hedge-)/.test(name)
    if (
      !treeBatch &&
      !garden &&
      name !== 'item-batch' &&
      name !== 'merged-roof' &&
      (!owner || ['spawn', 'site', 'zone', 'level', 'building', 'trees:tree'].includes(owner.type))
    )
      return
    if (mats[0]?.type.includes('Basic') && !src.userData.slotId) return
    const material = Array.isArray(src.material) ? mats.map(materialFor) : materialFor(src.material)
    const copies = batch.isInstancedMesh ? batch.count : 1
    for (let i = 0; i < copies; i++) {
      const matrix = new T.Matrix4()
      if (batch.isInstancedMesh) batch.getMatrixAt(i, matrix)
      matrix.premultiply(src.matrixWorld)
      const pos = new T.Vector3().setFromMatrixPosition(matrix)
      let node = owner
      if (treeBatch) {
        const distance = (n: AnyNode) => {
          const xyz = (n as { position?: number[] }).position
          return xyz ? Math.hypot(xyz[0]! - pos.x, xyz[2]! - pos.z) : Infinity
        }
        node = trees.reduce((a, b) => (distance(a) < distance(b) ? a : b))
      } else if (garden && (!node || category(node.type) !== 'garden')) {
        node = nodes.find((n) => String(n.type) === 'trees:' + name.split('-')[0])
      }
      const kind = node && changes.has(node.id) ? category(node.type) : undefined
      const geo = kind === 'solar' ? src.geometry.clone() : src.geometry
      if (geo !== src.geometry) geometryCopies.push(geo)
      const mesh = new T.Mesh(geo, material)
      matrix.decompose(mesh.position, mesh.quaternion, mesh.scale)
      mesh.name = name
      if (kind === 'passive' && name === 'skylight-surface') {
        // Removing the skylight leaves a cut in the baked roof mesh. Fill it on the original pitch.
        const box = new T.Box3().setFromBufferAttribute(
          geo.getAttribute('position') as T.BufferAttribute,
        )
        const span = box.getSize(new T.Vector3())
        const patch = new T.BoxGeometry(span.x, 0.04, span.z)
        geometryCopies.push(patch)
        const cover = new T.Mesh(patch, coverMaterial)
        cover.position.copy(mesh.position)
        cover.quaternion.copy(mesh.quaternion)
        cover.translateY(-0.015)
        covers.push(cover)
        scene.add(cover)
      }
      mesh.castShadow = !garden || name.startsWith('hedge-')
      mesh.receiveShadow = true
      scene.add(mesh)
      if (name === 'merged-roof' || src.userData.wallFrameKey) bounds.expandByObject(mesh)
      if (!kind) continue
      const count = node?.type === 'solar-panel' ? node.rows * node.columns : 1
      const delay =
        kind === 'trees'
          ? (Math.max(0, trees.indexOf(node!)) / trees.length) * 0.48
          : kind === 'garden' && !name.startsWith('lawn-')
            ? 0.43
            : 0
      if (kind === 'solar') solarCount += count
      moving.push({
        mesh,
        kind,
        scale: mesh.scale.clone(),
        delay,
        count,
        groups: kind === 'solar' ? geo.groups.map((group) => group.count) : undefined,
      })
    }
  })
  if (bounds.isEmpty() || !moving.length) throw Error('模型仍在加载，请返回全景后重试')
  const center = bounds.getCenter(new T.Vector3())
  const size = bounds.getSize(new T.Vector3())
  const radius = Math.max(12, Math.hypot(size.x, size.z) / 2 + 6)
  center.y = Math.max(-0.55, size.y * 0.2 - 1.6)
  const ground = new T.Mesh(
    new T.PlaneGeometry(400, 400),
    new T.MeshStandardMaterial({ color: 0xdce5e9 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = Math.min(-0.09, bounds.min.y - 0.04)
  ground.receiveShadow = true
  scene.add(ground, new T.HemisphereLight(0xfffdfa, 0xe2eef4, 1.75))
  const sun = new T.DirectionalLight(0xfff9f0, 2.0)
  sun.position.copy(center).add(new T.Vector3(-12, 23, 14))
  sun.target.position.copy(center)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    far: 100,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.0004
  scene.add(sun, sun.target)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
  renderer.setClearColor(0xe9eeec)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.setScissorTest(true)
  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(center)
  controls.enablePan = false
  controls.minDistance = 4
  controls.maxDistance = radius * 6
  controls.maxPolarAngle = Math.PI * 0.475
  let dirty = true
  controls.addEventListener('change', () => {
    dirty = true
  })
  let width = 0,
    height = 0,
    last = ''
  let auto = true
  controls.addEventListener('start', () => {
    auto = false
  })
  function setTime(time: number, enabled: Set<RetrofitKind>) {
    for (const cover of covers) cover.visible = !enabled.has('passive') || time < 4.4
    let offset = 0
    for (const { mesh, kind, scale, delay, count, groups } of moving) {
      const stage = stages.find((s) => s.key === kind)!
      const amount = enabled.has(kind)
        ? fraction(fraction(time, stage.start, stage.end), delay, 1)
        : 0
      const t = amount * amount * (3 - 2 * amount)
      mesh.visible = t > 0
      if (kind === 'solar' && groups) {
        const installed = Math.max(0, Math.min(count, Math.floor(amount * solarCount) - offset))
        offset += count
        mesh.visible = installed > 0
        // Each array packs the module frames and glazing into separate, ordered index groups.
        mesh.geometry.groups.forEach((g, i) => {
          g.count = Math.floor((groups[i]! * installed) / count / 3) * 3
        })
      } else if (kind === 'passive') {
        mesh.scale.copy(scale)
        if (mesh.name === 'gutter-surface' || mesh.name === 'ridge-vent-surface') mesh.scale.x *= t
        else mesh.scale.multiplyScalar(t)
      } else mesh.scale.copy(scale).multiplyScalar(t)
    }
  }

  return {
    reset() {
      auto = true
      dirty = true
    },
    render(mode: ShowMode, time: number, slider: number, enabled: Set<RetrofitKind>) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      if (w !== width || h !== height) {
        width = w
        height = h
        renderer.setSize(w, h, false)
        dirty = true
      }
      const signature = [mode, time, slider, ...enabled].join('/')
      if (!dirty && signature === last) return
      if (!last.startsWith(mode)) auto = true
      last = signature
      const split = mode === 'split'
      const cut = Math.round(w * (split ? 0.5 : slider / 100))
      camera.aspect = (split ? w / 2 : w) / h
      camera.updateProjectionMatrix()
      if (auto) {
        const fly = mode === 'play'
        const orbit = fly ? fraction(time, 8.4, duration) : 1
        const angle = fly ? -0.62 + orbit * orbit * (3 - 2 * orbit) * 1.3 : 0.68
        const roof = fly ? Math.sin(Math.PI * fraction(time, 0, 5.5)) ** 2 : 0
        const elevation = 0.53 + roof * 0.32
        const distance = radius * Math.max(2.72, 3.82 / camera.aspect) * (1 - 0.35 * roof)
        controls.target.copy(center)
        controls.target.y += roof * size.y * 0.5
        camera.position
          .setFromSphericalCoords(distance, Math.PI / 2 - elevation, angle)
          .add(controls.target)
        controls.update()
      }
      const draw = (x: number, width: number, at: number) => {
        if (!width) return
        setTime(at, enabled)
        renderer.setViewport(split ? x : 0, 0, split ? width : w, h)
        renderer.setScissor(x, 0, width, h)
        renderer.render(scene, camera)
      }
      if (mode === 'play') draw(0, w, time)
      else {
        draw(0, cut, 0)
        draw(cut, w - cut, duration)
      }
      dirty = false
    },
    dispose() {
      controls.dispose()
      materials.forEach((m) => m.dispose())
      geometryCopies.forEach((g) => g.dispose())
      coverMaterial.dispose()
      ground.material.dispose()
      ground.geometry.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}
