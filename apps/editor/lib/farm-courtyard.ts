import type { AnyNode } from '@aedifex/core'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

// This architectural study is fitted to the 9 × 6.5 m farmhouse only.
export function isFarmhouse(nodes: AnyNode[]) {
  const walls = nodes.filter((n) => n.type === 'wall')
  return (
    nodes.some(
      (n) =>
        n.type === 'building' &&
        n.name === '待改造传统农宅' &&
        n.rotation.every((v) => v === 0) &&
        n.position.every((v) => v === 0),
    ) &&
    walls.length === 4 &&
    walls.every(
      (w) =>
        w.height === 2.9 &&
        [w.start, w.end].every((p) => Math.abs(p[0]) === 4.5 && Math.abs(p[1]) === 3.25),
    ) &&
    nodes.some(
      (n) => n.type === 'roof-segment' && n.width === 9.2 && n.depth === 6.7 && n.pitch === 28,
    ) &&
    nodes.filter((n) => n.type === 'window').length === 2 &&
    nodes.filter((n) => n.type === 'door').length === 1
  )
}

export type FarmLighting = 'daylight' | 'sunrise'

export function addCourtyard(
  scene: T.Scene,
  trees: T.Mesh[],
  onProgress?: (loaded: number, total: number) => void,
) {
  const site = new T.Group(),
    original = new T.Group(),
    renovated = new T.Group(),
    landscape = new T.Group()
  site.name = '北方农宅'
  original.name = '原有砖宅'
  renovated.name = '木廊与围护更新'
  landscape.name = '透水庭院'
  scene.add(site)
  site.add(original, renovated, landscape)
  const manager = new T.LoadingManager()
  let disposed = false
  let settled = false
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null
  const ready = new Promise<void>((resolve) => {
    const done = () => {
      if (settled) return
      settled = true
      if (fallbackTimer) {
        clearTimeout(fallbackTimer)
        fallbackTimer = null
      }
      resolve()
    }
    manager.onProgress = (_url, loaded, total) => {
      onProgress?.(loaded, total)
    }
    manager.onLoad = done
    manager.onError = (url) => {
      console.warn('[farm-courtyard] asset failed to load:', url)
    }
    // Safety guard so a single flaky asset never stalls the showcase indefinitely.
    fallbackTimer = setTimeout(done, 15000)
  })
  const loader = new T.TextureLoader(manager)
  const textures = new Set<T.Texture>()
  function surface(name: string, tint: number, scale: number) {
    function channel(suffix: string) {
      const map = loader.load('/farm/' + name + '_' + suffix + '.jpg')
      map.wrapS = map.wrapT = T.RepeatWrapping
      map.anisotropy = 8
      map.repeat.setScalar(1 / scale)
      textures.add(map)
      return map
    }
    const map = channel('Diffuse')
    map.colorSpace = T.SRGBColorSpace
    const mat = new T.MeshStandardMaterial({
      map,
      normalMap: channel('nor_gl'),
      roughnessMap: channel('Rough'),
      color: tint,
      normalScale: new T.Vector2(0.72, 0.72),
    })
    if (['brick_wall_001', 'wood_floor_deck', 'brick_pavement', 'dirt_floor'].includes(name)) {
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
         diffuseColor.rgb = mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb, vec3(.299,.587,.114))), .57);`,
        )
      }
    }
    return mat
  }
  const brick = surface('brick_wall_001', 0xb4babd, 1.85)
  const tile = surface('grey_roof_tiles_02', 0x8596a1, 1.95)
  const plaster = surface('grey_plaster', 0xfff6e0, 3)
  const timber = surface('wood_floor_deck', 0xc7c2ac, 2.3)
  timber.roughness = 1.0
  timber.envMapIntensity = 0.16
  const paving = surface('brick_pavement', 0xecefe9, 2.2)
  const earth = surface('dirt_floor', 0xafb5bd, 3.2)
  const grass = surface('grass_ground', 0x9fcfa3, 2.9)
  const plain = (color: number) => new T.MeshStandardMaterial({ color })
  const dark = plain(0x262c2c),
    oak = plain(0xa27654),
    old = plain(0x544438),
    stone = plain(0x817b70)
  const linen = plain(0xc2ac91)
  const glass = new T.MeshStandardMaterial({
    color: 0x8ca1a0,
    roughness: 0.095,
    metalness: 0.64,
    transparent: true,
    opacity: 0.79,
    envMapIntensity: 2.4,
  })
  const lamp = new T.MeshStandardMaterial({
    color: 0xffdda0,
    emissive: 0xffb45a,
    emissiveIntensity: 1.6,
  })
  const geometries = new Map<string, T.BoxGeometry>()
  // Project in metres, so one brick course has the same height on piers and walls.
  function box(
    parent: T.Object3D,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const key = [w, h, d].join('/')
    let geo = geometries.get(key)
    if (!geo) {
      geo = new T.BoxGeometry(w, h, d)
      const uv = geo.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) {
        const face = Math.floor(i / 8)
        uv.setXY(i, uv.getX(i) * (face === 0 ? d : w), uv.getY(i) * (face === 1 ? d : h))
      }
      geometries.set(key, geo)
    }
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    mesh.castShadow = mat !== glass
    parent.add(mesh)
    return mesh
  }
  const gLoader = new GLTFLoader(manager)
  function furnish(parent: T.Group, name: string, placements: number[][]) {
    gLoader.load('/farm/' + name + '/model.gltf', (g) => {
      if (disposed) {
        release(g.scene)
        return
      }
      const bounds = new T.Box3().setFromObject(g.scene)
      const center = bounds.getCenter(new T.Vector3())
      const span = bounds.getSize(new T.Vector3())
      g.scene.position.sub(new T.Vector3(center.x, bounds.min.y, center.z))
      g.scene.traverse((obj) => {
        obj.castShadow = true
        obj.receiveShadow = true
      })
      for (const p of placements) {
        const group = new T.Group()
        group.name = name
        group.add(g.scene.clone())
        group.position.set(p[0]!, p[1]!, p[2]!)
        group.rotation.y = p[4] ?? 0
        group.scale.setScalar(p[3]! / Math.max(span.x, span.z))
        parent.add(group)
      }
    })
  }
  const skyLoader = new HDRLoader(manager)
  const skyCache: Partial<Record<FarmLighting, T.DataTexture>> = {}
  const applySky = (mode: FarmLighting, tex: T.DataTexture) => {
    if (disposed) return
    tex.mapping = T.EquirectangularReflectionMapping
    scene.background = tex
    scene.environment = tex
    if (mode === 'sunrise') {
      scene.backgroundRotation.y = scene.environmentRotation.y = 2.15
      scene.backgroundIntensity = 0.88
      scene.environmentIntensity = 0.42
      scene.backgroundBlurriness = 0.014
      scene.fog = new T.FogExp2(0xe9d4be, 0.0105)
      lamp.emissiveIntensity = 3.2
    } else {
      scene.backgroundRotation.y = scene.environmentRotation.y = 1.05
      scene.backgroundIntensity = 0.93
      scene.environmentIntensity = 0.62
      scene.backgroundBlurriness = 0.017
      scene.fog = new T.FogExp2(0xe4e1d6, 0.009)
      lamp.emissiveIntensity = 1.6
    }
  }
  const sky = skyLoader.load('/farm/rural_landscape.hdr', (tex) => {
    skyCache.daylight = tex
    applySky('daylight', tex)
  })
  scene.fog = new T.FogExp2(0xe4e1d6, 0.009)
  const warmGlow = new T.PointLight(0xffb45a, 0, 9.5, 1.6)
  warmGlow.position.set(0, 2.25, 3.85)
  renovated.add(warmGlow)
  let activeLighting: FarmLighting = 'daylight'
  const setLighting = async (mode: FarmLighting): Promise<void> => {
    activeLighting = mode
    warmGlow.intensity = mode === 'sunrise' ? 3.2 : 0
    const cached = skyCache[mode]
    if (cached) {
      applySky(mode, cached)
      return
    }
    const file = mode === 'sunrise' ? '/farm/spruit_sunrise.hdr' : '/farm/rural_landscape.hdr'
    await new Promise<void>((resolve) => {
      new HDRLoader().load(
        file,
        (tex) => {
          if (disposed) {
            tex.dispose()
            resolve()
            return
          }
          skyCache[mode] = tex
          if (activeLighting === mode) applySky(mode, tex)
          resolve()
        },
        undefined,
        () => resolve(),
      )
    })
  }
  const field = box(site, grass, 0, -0.24, 0, 130, 0.2, 130)
  field.userData.backdrop = true
  const lawn = grass.clone()
  lawn.color.set(0x86dd86)
  const turf = box(landscape, lawn, 0, -0.107, 0.6, 20, 0.12, 17.2)
  const blades = new T.BufferGeometry()
  const points: number[] = [],
    colors: number[] = []
  let seed = 23987
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 31000; i++) {
    const x = rand() * 19.4 - 9.7,
      z = rand() * 16.6 - 7.8
    if (
      (Math.abs(x) < 4.8 && z < 4.8 && z > -3.5) ||
      (Math.abs(x) < 1.22 && z > 4.65) ||
      (Math.abs(x) < 5.1 && z > 4.35 && z < 7.1) ||
      (x > 4.48 && x < 7.7 && z > 0.8 && z < 6.3)
    )
      continue
    const h = 0.024 + rand() * 0.085
    const k = 0.45 + rand() * 0.9
    for (let j = 0; j < 3; j++) {
      const a = j * 2.09 + rand() * 0.4,
        u = Math.sin(a),
        v = Math.cos(a)
      points.push(
        x - u * 0.008,
        -0.049,
        z - v * 0.008,
        x + u * 0.008,
        -0.049,
        z + v * 0.008,
        x + v * h * 0.54,
        h - 0.049,
        z - u * h * 0.54,
      )
      colors.push(0.026, 0.046, 0.008, 0.033, 0.055, 0.009, 0.186 * k, 0.287 * k, 0.052 * k)
    }
  }
  blades.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  blades.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  blades.computeVertexNormals()
  const meadow = new T.Mesh(
    blades,
    new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
  )
  meadow.receiveShadow = true
  landscape.add(meadow)
  box(site, earth, 0, -0.16, 0.6, 19.94, 0.15, 17.1)
  box(site, brick, 0, 0.64, -8.3, 21, 1.42, 0.27)
  box(site, stone, 0, 1.39, -8.3, 21.2, 0.09, 0.38)
  for (const side of [-1, 1]) {
    box(site, brick, 10.35 * side, 0.45, -0.2, 0.26, 1.05, 16.3)
    box(site, stone, 10.35 * side, 1, -0.2, 0.38, 0.08, 16.5)
    for (let i = 0; i < 5; i++) box(site, brick, 10.35 * side, 0.5, -8.22 + i * 4, 0.41, 1.22, 0.41)
  }
  // Reuse the live vegetation geometry beyond the boundary for both views.
  for (const src of trees) {
    if (src.position.x > 0 || src.position.z > 3) continue
    const conifer = src.position.z < 0
    const clump = new T.InstancedMesh(src.geometry, src.material, 18)
    const transform = new T.Object3D()
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4 + (conifer ? 0 : 1.12)
      const r = (Math.cos(a) > 0.18 ? 27 : 14) + (i % 6) * 1.85
      transform.position.set(r * Math.sin(a), -0.37, r * Math.cos(a))
      transform.rotation.y = a
      transform.scale.copy(src.scale).multiplyScalar(0.72 + (i % 5) * 0.18)
      transform.updateMatrix()
      clump.setMatrixAt(i, transform.matrix)
    }
    clump.name = '远景林带'
    clump.userData.sharedGeometry = true
    site.add(clump)
  }
  // Keep the load-bearing footprint, ridge, rear wall and foundation common to both states.
  box(site, stone, 0, 0.038, 0, 9.23, 0.26, 6.74)
  box(site, brick, 0, 1.55, -3.25, 9, 2.86, 0.22)
  box(site, old, 0, 2.81, 0, 9.88, 0.13, 7.34)
  for (const sign of [-1, 1]) {
    const pitch = (28 * Math.PI) / 180
    box(site, dark, sign * 4.99, 3.897, 1.87 * sign, 0.095, 0.17, 4.28).rotation.x = sign * pitch
    box(site, dark, -sign * 4.99, 3.897, 1.87 * sign, 0.095, 0.17, 4.28).rotation.x = sign * pitch
    box(site, tile, 0, 3.89, sign * 1.87, 9.94, 0.066, 4.24).rotation.x = sign * pitch
    box(site, old, 0, 2.824, sign * 3.73, 10, 0.15, 0.12)
    for (let i = -12; i <= 12; i++)
      box(site, old, i * 0.395, 2.755, sign * 3.48, 0.081, 0.125, 0.51)
    const end = new T.Shape()
    end.moveTo(-3.36, 0)
    end.lineTo(3.36, 0)
    end.lineTo(0, 1.84)
    end.closePath()
    const endGeo = new T.ExtrudeGeometry(end, { depth: 0.28, bevelEnabled: false })
    for (const group of [original, renovated]) {
      const gable = new T.Mesh(endGeo, group === original ? brick : timber)
      gable.position.set(sign * 4.5 - 0.14, 2.91, 0)
      gable.rotation.y = Math.PI / 2
      gable.castShadow = gable.receiveShadow = true
      group.add(gable)
    }
    box(original, brick, sign * 4.5, 1.48, 0, 0.25, 2.82, 6.7)
    box(renovated, plaster, sign * 4.5, 1.48, 0, 0.32, 2.82, 6.68)
    box(renovated, dark, sign * 4.68, 1.48, 0.8, 0.08, 2.1, 1.52)
    box(renovated, glass, sign * 4.73, 1.48, 0.8, 0.025, 1.99, 1.4)
    for (let i = 0; i < 13; i++)
      box(renovated, oak, sign * 4.81, 1.48, 0.02 + i * 0.13, 0.16, 2.23, 0.044)
    box(renovated, dark, sign * 4.67, 0.28, 0, 0.07, 0.29, 6.66)
    box(renovated, dark, sign * 4.66, 1.42, 3.52, 0.095, 2.9, 0.095)
    box(renovated, dark, sign * 4.66, 0.19, 3.68, 0.11, 0.1, 0.36)
    box(renovated, dark, sign * 4.66, 2.78, 3.64, 0.11, 0.12, 0.31)
  }
  box(site, dark, 0, 4.99, 0, 10.11, 0.1, 0.22)
  box(original, brick, 0, 1.47, 3.25, 9.17, 2.86, 0.25)
  box(original, stone, 0, 0.25, 3.39, 9.12, 0.32, 0.072)
  for (const x of [-2.5, 2.5]) {
    box(original, old, x, 1.6, 3.415, 1.24, 1.31, 0.12)
    box(original, glass, x, 1.6, 3.48, 1.1, 1.16, 0.028)
    box(original, stone, x, 0.94, 3.51, 1.4, 0.095, 0.31)
    box(original, old, x, 1.65, 3.515, 1.16, 0.041, 0.04)
    for (const dx of [-0.27, 0, 0.27]) box(original, old, x + dx, 1.6, 3.515, 0.036, 1.18, 0.045)
  }
  box(original, old, 0, 1.19, 3.47, 1.21, 2.16, 0.18)
  for (let i = -3; i <= 3; i++) box(original, timber, i * 0.148, 1.16, 3.58, 0.143, 2, 0.085)
  for (const x of [-0.106, 0.106]) {
    box(original, old, x, 1.2, 3.642, 0.089, 0.154, 0.031)
    box(original, stone, x, 1.2, 3.669, 0.045, 0.085, 0.03)
  }
  for (const y of [0.32, 1.87]) box(original, old, 0, y, 3.636, 1.1, 0.113, 0.047)
  box(original, old, 0, 2.34, 3.57, 1.46, 0.12, 0.46)
  box(original, stone, 0, 0.017, 3.84, 1.59, 0.22, 0.69)
  for (let i = 0; i < 7; i++)
    box(original, stone, Math.sin(i) * 0.06, -0.06, 4.64 + i * 0.77, 0.87, 0.084, 0.61).rotation.y =
      0.1 * Math.sin(i)
  furnish(original, 'painted_wooden_bench', [[-2.52, -0.07, 3.99, 1.64, 0]])

  box(renovated, plaster, 0, 2.64, 3.23, 9.22, 0.49, 0.32)
  box(renovated, timber, 0, 1.28, 3.235, 1.91, 2.34, 0.23)
  box(renovated, oak, 0, 1.29, 3.38, 1.88, 2.34, 0.066)
  box(renovated, old, 0, 1.27, 3.377, 1.28, 2.28, 0.084)
  for (let i = 0; i < 9; i++)
    box(renovated, oak, -0.503 + i * 0.126, 1.26, 3.44, 0.121, 2.17, 0.062)
  box(renovated, dark, 0.39, 1.17, 3.503, 0.035, 0.71, 0.065)
  for (const s of [-1, 1]) {
    const x = s * 2.54
    box(renovated, plaster, 4.28 * s, 1.38, 3.21, 0.64, 2.51, 0.37)
    box(renovated, dark, x, 0.194, 3.26, 3.16, 0.092, 0.26)
    box(renovated, dark, x, 2.373, 3.26, 3.16, 0.092, 0.26)
    box(renovated, old, x, 1.28, 1.27, 3.64, 2.49, 0.18)
    box(renovated, timber, x, 0.14, 2.2, 3.4, 0.08, 2.14)
    box(renovated, linen, x, 0.44, 1.87, 1.86, 0.41, 0.76)
    box(renovated, linen, x, 0.78, 1.56, 1.86, 0.34, 0.18)
    for (let i = 0; i < 10; i++)
      box(
        renovated,
        linen,
        x + s * (0.82 + i * 0.064),
        1.28,
        2.97 + 0.05 * Math.sin(i * 2.1),
        0.072,
        2.21,
        0.085,
      )
    box(renovated, glass, x, 1.27, 3.27, 3.16, 2.18, 0.023)
    for (let i = 0; i <= 3; i++)
      box(renovated, dark, x - 1.56 + i * 1.04, 1.28, 3.28, 0.055, 2.22, 0.125)
    box(renovated, dark, x, 2.02, 3.28, 3.16, 0.038, 0.125)
    box(renovated, dark, s * 0.82, 1.75, 3.42, 0.087, 0.36, 0.092)
    box(renovated, lamp, s * 0.82, 1.75, 3.47, 0.063, 0.29, 0.012)
    for (let j = 0; j < 5; j++)
      box(renovated, oak, s * (4.025 + 0.109 * j), 1.36, 3.48, 0.048, 2.38, 0.16)
  }
  // Horizontal fins create depth and cast a fine shadow across the upper glass.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      box(renovated, oak, sign * 2.48, 2.06 + i * 0.104, 3.43, 2.97, 0.036, 0.185)
    box(renovated, oak, sign * 2.52, 0.225, 3.4, 3.06, 0.063, 0.21)
  }
  const veranda = new T.Group()
  renovated.add(veranda)
  box(veranda, timber, 0, 2.55, 3.95, 9.46, 0.115, 1.55)
  box(veranda, dark, 0, 2.63, 3.95, 9.59, 0.09, 1.66)
  box(veranda, dark, 0, 2.566, 4.756, 9.59, 0.181, 0.075)
  for (const x of [-4.49, -0.92, 0.92, 4.49]) {
    box(veranda, dark, x, 1.31, 4.51, 0.105, 2.54, 0.105)
    box(veranda, oak, x, 1.35, 4.576, 0.083, 2.31, 0.032)
  }
  for (let j = 0; j < 41; j++) box(veranda, oak, -4.53 + j * 0.226, 2.47, 3.98, 0.062, 0.086, 1.4)
  box(veranda, lamp, 0, 2.42, 3.64, 8.96, 0.023, 0.036)
  box(renovated, dark, 0, 0.023, 3.98, 9.45, 0.21, 1.59)
  box(renovated, timber, 0, 0.146, 3.98, 9.5, 0.073, 1.66)
  box(renovated, stone, 0, 0.03, 5, 2.2, 0.147, 0.44)
  box(landscape, paving, 0, -0.022, 7.44, 2.27, 0.064, 4.58)
  const slab = plaster.clone()
  slab.color.set(0xb8b3a9)
  for (let i = 0; i < 8; i++) box(landscape, slab, 0, 0.014, 5.34 + 0.585 * i, 1.58, 0.029, 0.51)
  for (let i = 0; i < 5; i++) box(landscape, slab, 4.65 + i * 0.49, 0.006, 5.59, 0.425, 0.059, 1.08)
  for (const sign of [-1, 1]) {
    box(landscape, stone, sign * 1.16, 0.006, 7.42, 0.065, 0.076, 4.61)
    for (let i = 0; i < 3; i++) {
      const z = 5.42 + i * 1.93
      box(landscape, dark, sign * 1.26, 0.185, z, 0.095, 0.46, 0.095)
      box(landscape, lamp, sign * 1.26, 0.39, z, 0.103, 0.06, 0.103)
    }
  }
  box(landscape, timber, 6.07, 0.045, 3.02, 2.91, 0.16, 3.68)
  furnish(landscape, 'outdoor_table_chair_set_01', [[6.05, 0.133, 3.1, 2.35, 0.16]])
  furnish(landscape, 'planter_box_01', [[6, 0.127, 1.45, 1.94, 0]])
  furnish(renovated, 'potted_plant_01', [
    [-3.99, 0.186, 4.02, 0.96, 0],
    [1.37, 0.186, 3.86, 0.69, 0.4],
  ])
  const shadeData = new Uint8Array(64 * 64 * 4)
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot((x - 31.5) / 31.5, (y - 31.5) / 31.5)
      shadeData[4 * (y * 64 + x) + 3] = Math.round(155 * Math.max(0, 1 - d * d) ** 2)
    }
  const shadeMap = new T.DataTexture(shadeData, 64, 64)
  shadeMap.magFilter = T.LinearFilter
  shadeMap.needsUpdate = true
  const shadeMat = new T.MeshBasicMaterial({ map: shadeMap, transparent: true, depthWrite: false })
  const shadeShape = new T.PlaneGeometry()
  function shade(parent: T.Group, x: number, z: number, w: number, d: number, h: number) {
    const o = new T.Mesh(shadeShape, shadeMat)
    o.userData.backdrop = true
    o.rotation.x = -Math.PI / 2
    o.scale.set(w, d, 1)
    o.position.set(x, h, z)
    parent.add(o)
  }
  shade(original, -2.52, 4, 2.55, 1.23, -0.08)
  shade(landscape, 6, 3.1, 3.7, 3.4, 0.129)
  for (const sign of [-1, 1]) {
    shade(landscape, sign * 3.1, 5.79, 4.7, 3.62, -0.038)
    shade(site, sign * 4.45, 0, 2.05, 9, -0.035)
    shade(site, 0, sign * 3.4, 13, 2.88, -0.033)
  }
  function release(group: T.Object3D) {
    const mats = new Set<T.Material>()
    const geos = new Set<T.BufferGeometry>()
    group.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
      if (!(o instanceof T.Mesh) || o.userData.sharedGeometry) return
      geos.add(o.geometry)
      for (const mat of [o.material].flat()) mats.add(mat)
    })
    mats.forEach((m) => {
      for (const prop of Object.values(m)) if (prop instanceof T.Texture) textures.add(prop)
      m.dispose()
    })
    geos.forEach((g) => g.dispose())
    textures.forEach((t) => t.dispose())
  }
  return {
    ready,
    setLighting,
    update(facade: number, garden: number) {
      original.visible = facade < 0.33
      renovated.visible = !original.visible
      veranda.scale.set(1, 1, Math.max(0.001, (facade - 0.33) / 0.67))
      veranda.position.z = 3.25 * (1 - veranda.scale.z)
      landscape.visible = garden > 0.01
      turf.scale.setScalar(Math.max(0.01, Math.min(1, garden * 1.65)))
      turf.scale.y = 1
      for (const child of landscape.children) if (child !== turf) child.visible = garden > 0.57
    },
    dispose() {
      disposed = true
      if (fallbackTimer) {
        clearTimeout(fallbackTimer)
        fallbackTimer = null
      }
      release(site)
      new Set([sky, ...Object.values(skyCache)]).forEach((tex) => tex?.dispose())
    },
  }
}
