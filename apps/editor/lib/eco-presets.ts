import {
  type AnyNode,
  BuildingNode,
  DoorNode,
  FenceNode,
  GutterNode,
  LevelNode,
  RidgeVentNode,
  RoofNode,
  RoofSegmentNode,
  SiteNode,
  SkylightNode,
  SlabNode,
  SolarPanelNode,
  SpawnNode,
  StairNode,
  StairSegmentNode,
  WallNode,
  WindowNode,
  ZoneNode,
} from '@aedifex/core'
import { HedgeNode, LawnNode, PlantingNode, TreeNode } from '@aedifex/core/schema/nature'
import type { SceneGraph } from '@aedifex/editor'

export type EcoPresetId = 'rural-zero-carbon' | 'eco-community-2f' | 'baseline-retrofit'

export interface EcoPresetMeta {
  id: EcoPresetId
  name: string
  subtitle: string
  badge: string
  badgeTone: 'emerald' | 'sky' | 'amber'
  trackTag: string
  scaleTag: string
  highlights: string[]
  description: string
}

export const ECO_PRESETS: EcoPresetMeta[] = [
  {
    id: 'rural-zero-carbon',
    name: '北方零碳农家小院（A+ 示范）',
    subtitle: '单层农宅 · 屋顶光伏 + 雨水花园 + 防风遮阴林',
    badge: '推荐体验 · A+ 零碳样板',
    badgeTone: 'emerald',
    trackTag: '乡村振兴与绿色农业',
    scaleTag: '单层 70 m² · 庭院 420 m²',
    highlights: ['14 块屋顶单晶硅光伏板', '双檐雨水天沟 + 屋脊拔风', '海绵草坪与防风遮阴树阵'],
    description:
      '完整展示农村自建房零碳生态改造样板：南向大窗被动采暖、坡屋顶分布式光伏、雨水集蓄花境与北侧防风松林。',
  },
  {
    id: 'eco-community-2f',
    name: '双层低碳生态社区模块（多层演示）',
    subtitle: '双层生态驿站 · 支持 3D 爆炸分层与室内漫游',
    badge: '答辩亮点 · 爆炸分层',
    badgeTone: 'sky',
    trackTag: '绿色能源与低碳转型',
    scaleTag: '双层 159 m² · 社区级模块',
    highlights: ['双层建筑 + 室内 3D 楼梯', '主屋顶 + 偏坡双光伏阵列', '二层生态露台与口袋公园'],
    description:
      '面向乡镇社区驿站与低碳建筑群的可复制双层模块，点击右上角「爆炸分层」即可立体拆解各楼层空间与光伏屋面。',
  },
  {
    id: 'baseline-retrofit',
    name: '待改造老旧农宅（改造前基线）',
    subtitle: 'C 级现状基线 · 用于演示「一键零碳 3D 改造」',
    badge: '对比演示 · C → A+',
    badgeTone: 'amber',
    trackTag: '改前 / 改后实景对比',
    scaleTag: '单层 58.5 m² · 零绿色设施',
    highlights: ['无光伏 / 无绿化 / 采光不足', '进入后点击「一键零碳改造」', '实时见证绿构评分飙升'],
    description:
      '真实还原未改造传统农宅现状，进入 3D 编辑器后点击左侧「绿构」面板的一键改造按钮，现场演示从 C 级跃升至 A+ 级。',
  },
]

class GraphBuilder {
  nodes: Record<string, AnyNode> = {}
  rootNodeIds: string[] = []

  add<T extends { id: string }>(node: T, parentId: string | null = null): T {
    const record = node as unknown as AnyNode
    record.parentId = parentId
    this.nodes[record.id] = record
    if (parentId === null) {
      this.rootNodeIds.push(record.id)
    } else {
      const parent = this.nodes[parentId] as { children?: string[] } | undefined
      if (parent) {
        if (!Array.isArray(parent.children)) parent.children = []
        if (!parent.children.includes(record.id)) parent.children.push(record.id)
      }
    }
    return node
  }

  build(): SceneGraph {
    return {
      nodes: this.nodes,
      rootNodeIds: this.rootNodeIds as SceneGraph['rootNodeIds'],
    }
  }
}

function makeCamera(position: [number, number, number], target: [number, number, number]) {
  return {
    position,
    target,
    mode: 'perspective' as const,
  }
}

function addWallWithOpenings(
  b: GraphBuilder,
  levelId: string,
  opts: {
    name: string
    start: [number, number]
    end: [number, number]
    height?: number
    thickness?: number
    windows?: Array<{
      name: string
      u: number
      width: number
      height: number
      sill?: number
      columns?: number[]
    }>
    doors?: Array<{
      name: string
      u: number
      width: number
      height?: number
      leafCount?: 1 | 2
      glazed?: boolean
    }>
  },
) {
  const wall = b.add(
    WallNode.parse({
      name: opts.name,
      start: opts.start,
      end: opts.end,
      height: opts.height ?? 3.0,
      thickness: opts.thickness ?? 0.24,
      slots: {
        a: 'library:preset-cream',
        b: 'library:preset-softwhite',
      },
    }),
    levelId,
  )

  for (const w of opts.windows ?? []) {
    const sill = w.sill ?? 0.85
    b.add(
      WindowNode.parse({
        name: w.name,
        wallId: wall.id,
        position: [w.u, sill + w.height / 2, 0],
        width: w.width,
        height: w.height,
        windowType: 'casement',
        columnRatios: w.columns ?? [0.5, 0.5],
        sill: true,
      }),
      wall.id,
    )
  }

  for (const d of opts.doors ?? []) {
    const h = d.height ?? 2.15
    b.add(
      DoorNode.parse({
        name: d.name,
        wallId: wall.id,
        position: [d.u, h / 2, 0],
        width: d.width,
        height: h,
        doorType: d.glazed ? 'french' : 'hinged',
        leafCount: d.leafCount ?? 1,
      }),
      wall.id,
    )
  }

  return wall
}

function buildRuralZeroCarbonPreset(): SceneGraph {
  const b = new GraphBuilder()

  const site = b.add(
    SiteNode.parse({
      name: '北方零碳农家小院场地',
      polygon: {
        type: 'polygon',
        points: [
          [-18, -16],
          [18, -16],
          [18, 18],
          [-18, 18],
        ],
      },
      camera: makeCamera([19, 13.5, 22], [0, 2.0, 0.5]),
    }),
    null,
  )

  const building = b.add(
    BuildingNode.parse({
      name: '零碳示范主宅',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
    }),
    site.id,
  )

  const level0 = b.add(
    LevelNode.parse({
      name: '首层生活空间',
      level: 0,
      height: 3.1,
      camera: makeCamera([19, 13.5, 22], [0, 2.0, 0.5]),
    }),
    building.id,
  )

  const roofLevel = b.add(
    LevelNode.parse({
      name: '光伏生态屋面层',
      level: 1,
      height: 2.4,
      camera: makeCamera([21, 14.5, 23], [0, 2.2, 0.5]),
    }),
    building.id,
  )

  b.add(SpawnNode.parse({ name: '庭院入口', position: [0, 0, 8.5] }), level0.id)

  // Floor slab (10m x 7m: x in [-5, 5], z in [-3.5, 3.5])
  b.add(
    SlabNode.parse({
      name: '保温地坪楼板',
      polygon: [
        [-5, -3.5],
        [5, -3.5],
        [5, 3.5],
        [-5, 3.5],
      ],
      elevation: 0.12,
      thickness: 0.12,
    }),
    level0.id,
  )

  // Room zones
  b.add(
    ZoneNode.parse({
      name: '南向阳光客厅',
      polygon: [
        [-1, -3.5],
        [5, -3.5],
        [5, 3.5],
        [-1, 3.5],
      ],
      color: '#10b981',
    }),
    level0.id,
  )
  b.add(
    ZoneNode.parse({
      name: '生态保温主卧',
      polygon: [
        [-5, 0],
        [-1, 0],
        [-1, 3.5],
        [-5, 3.5],
      ],
      color: '#0ea5e9',
    }),
    level0.id,
  )
  b.add(
    ZoneNode.parse({
      name: '厨卫与光储设备间',
      polygon: [
        [-5, -3.5],
        [-1, -3.5],
        [-1, 0],
        [-5, 0],
      ],
      color: '#f59e0b',
    }),
    level0.id,
  )

  // Exterior walls
  // South wall (z = +3.5, length 10m from x=-5 to x=5)
  addWallWithOpenings(b, level0.id, {
    name: '南向采光主墙',
    start: [-5, 3.5],
    end: [5, 3.5],
    height: 3.1,
    windows: [
      { name: '主卧南向保温窗', u: 2.0, width: 1.8, height: 1.55, sill: 0.85, columns: [0.5, 0.5] },
      {
        name: '客厅南向落地阳光窗',
        u: 7.7,
        width: 2.6,
        height: 1.85,
        sill: 0.55,
        columns: [0.33, 0.34, 0.33],
      },
    ],
    doors: [{ name: '庭院双开玻璃门', u: 5.0, width: 1.5, height: 2.2, leafCount: 2, glazed: true }],
  })

  // North wall (z = -3.5, smaller windows for winter heat retention)
  addWallWithOpenings(b, level0.id, {
    name: '北向保温墙',
    start: [5, -3.5],
    end: [-5, -3.5],
    height: 3.1,
    windows: [
      { name: '北向对流高窗', u: 2.8, width: 1.3, height: 1.0, sill: 1.35, columns: [0.5, 0.5] },
      { name: '设备间通风窗', u: 7.8, width: 1.0, height: 0.95, sill: 1.4, columns: [1] },
    ],
  })

  // East wall (x = +5, length 7m)
  addWallWithOpenings(b, level0.id, {
    name: '东向外墙',
    start: [5, 3.5],
    end: [5, -3.5],
    height: 3.1,
    windows: [
      { name: '东向晨光窗', u: 3.5, width: 1.7, height: 1.5, sill: 0.85, columns: [0.5, 0.5] },
    ],
  })

  // West wall (x = -5, length 7m)
  addWallWithOpenings(b, level0.id, {
    name: '西向外墙',
    start: [-5, -3.5],
    end: [-5, 3.5],
    height: 3.1,
    windows: [
      { name: '西向通风窗', u: 5.1, width: 1.4, height: 1.35, sill: 0.95, columns: [0.5, 0.5] },
    ],
  })

  // Interior partition walls
  addWallWithOpenings(b, level0.id, {
    name: '室内主隔墙',
    start: [-1, -3.5],
    end: [-1, 3.5],
    height: 3.1,
    thickness: 0.16,
    doors: [
      { name: '厨卫门', u: 1.8, width: 0.85, height: 2.1 },
      { name: '主卧门', u: 5.2, width: 0.9, height: 2.1 },
    ],
  })
  addWallWithOpenings(b, level0.id, {
    name: '卧厨隔墙',
    start: [-5, 0],
    end: [-1, 0],
    height: 3.1,
    thickness: 0.16,
  })

  // Pitched Gable Eco Roof + Solar Array + Rainwater Gutters + Ridge Vent + Skylight
  const roof = b.add(
    RoofNode.parse({
      name: '光伏生态坡屋顶',
      position: [0, 0, 0],
      rotation: 0,
      support: { kind: 'level' },
    }),
    roofLevel.id,
  )

  const roofSeg = b.add(
    RoofSegmentNode.parse({
      name: '主坡屋顶',
      position: [0, 0, 0],
      rotation: 0,
      roofType: 'gable',
      width: 10.2,
      depth: 7.2,
      wallHeight: 0.12,
      pitch: 28,
      overhang: 0.55,
      shingleThickness: 0.05,
      fascia: true,
      topMaterialPreset: 'library:roof-slate',
    }),
    roof.id,
  )

  // 2x7 rooftop PV solar panel array on sunny +Z slope (14 modules ≈ 4.85 kWp)
  b.add(
    SolarPanelNode.parse({
      name: '南坡分布式光伏阵列 (4.9 kWp)',
      roofSegmentId: roofSeg.id,
      position: [0, 0, 1.85],
      rotation: 0,
      rows: 2,
      columns: 7,
      panelWidth: 1.0,
      panelHeight: 1.65,
      gapX: 0.03,
      gapY: 0.03,
      mountingType: 'flush',
      standoffHeight: 0.06,
    }),
    roofSeg.id,
  )

  // Dual rainwater gutters (+Z and -Z eaves)
  const eaveZ = 7.2 / 2 + 0.55 - 0.04
  b.add(
    GutterNode.parse({
      name: '南檐雨水集蓄天沟',
      roofSegmentId: roofSeg.id,
      position: [0, 0, eaveZ],
      rotation: 0,
      length: 11.1,
    }),
    roofSeg.id,
  )
  b.add(
    GutterNode.parse({
      name: '北檐雨水集蓄天沟',
      roofSegmentId: roofSeg.id,
      position: [0, 0, -eaveZ],
      rotation: Math.PI,
      length: 11.1,
    }),
    roofSeg.id,
  )

  // Ridge passive ventilation strip
  b.add(
    RidgeVentNode.parse({
      name: '屋脊被动拔风通风带',
      roofSegmentId: roofSeg.id,
      position: [0, 0, 0],
      rotation: 0,
      length: 9.0,
      width: 0.32,
      height: 0.11,
      style: 'metal',
    }),
    roofSeg.id,
  )

  // Skylight on north slope
  b.add(
    SkylightNode.parse({
      name: '北坡自然采光天窗',
      roofSegmentId: roofSeg.id,
      position: [1.8, 0, -1.75],
      rotation: 0,
      skylightType: 'flat',
      width: 1.2,
      height: 1.45,
    }),
    roofSeg.id,
  )

  // Courtyard warm wooden fence around front yard (leaving entry gap at x in [-1.6, 1.6])
  const fenceRuns: Array<{ name: string; start: [number, number]; end: [number, number] }> = [
    { name: '西院生态木围栏', start: [-11.5, -8.5], end: [-11.5, 10.5] },
    { name: '东院生态木围栏', start: [11.5, -8.5], end: [11.5, 10.5] },
    { name: '北院生态木围栏', start: [-11.5, -8.5], end: [11.5, -8.5] },
    { name: '南院左侧围栏', start: [-11.5, 10.5], end: [-1.8, 10.5] },
    { name: '南院右侧围栏', start: [1.8, 10.5], end: [11.5, 10.5] },
  ]
  for (const run of fenceRuns) {
    b.add(
      FenceNode.parse({
        name: run.name,
        start: run.start,
        end: run.end,
        height: 1.35,
        color: '#a37b52',
      }),
      level0.id,
    )
  }

  // Lightweight procedural 3D trees (5 signature trees for silky 60 FPS even on laptops)
  const trees: Array<{
    name: string
    preset: 'oak' | 'pine' | 'aspen' | 'bush'
    size: 'small' | 'medium' | 'large'
    height: number
    pos: [number, number, number]
    rotY: number
  }> = [
    { name: '北侧防风松 1', preset: 'pine', size: 'medium', height: 7.6, pos: [-6.8, 0, -5.8], rotY: 0.4 },
    { name: '北侧防风松 2', preset: 'pine', size: 'medium', height: 8.2, pos: [6.8, 0, -5.8], rotY: 2.2 },
    { name: '西侧遮阴栎树', preset: 'oak', size: 'medium', height: 6.8, pos: [-7.8, 0, 1.8], rotY: 1.1 },
    { name: '东侧生态白杨', preset: 'aspen', size: 'medium', height: 6.4, pos: [7.8, 0, 2.0], rotY: 2.0 },
    { name: '前院生态灌木', preset: 'bush', size: 'medium', height: 1.6, pos: [-6.0, 0, 6.6], rotY: 0.6 },
  ]
  for (const t of trees) {
    b.add(
      TreeNode.parse({
        name: t.name,
        preset: t.preset,
        size: t.size,
        height: t.height,
        foliageDensity: 0.72,
        position: t.pos,
        rotation: [0, t.rotY, 0],
      }),
      level0.id,
    )
  }

  // Ecological garden nodes on Site (lightweight density=16, wind=0 for smooth 60 FPS)
  b.add(
    LawnNode.parse({
      name: '海绵透水生态草坪',
      outline: [
        [-10.2, -7.4],
        [10.2, -7.4],
        [10.2, 9.2],
        [-10.2, 9.2],
      ],
      height: 0.055,
      density: 16,
      color: '#5b8334',
      wind: 0,
      season: 'summer',
      flowerDensity: 0.25,
      flowers: [
        { species: 'daisy', share: 0.6 },
        { species: 'clover', share: 0.4 },
      ],
      seed: 2026,
    }),
    site.id,
  )

  b.add(
    PlantingNode.parse({
      name: '西侧雨水花园花境',
      outline: [
        [-5.2, 4.8],
        [-1.4, 4.8],
        [-1.4, 7.6],
        [-5.2, 7.6],
      ],
      center: [-3.3, 6.2],
      pattern: 'drifts',
      ground: 'mulch',
      edging: 'stone',
      seed: 108,
    }),
    site.id,
  )
  b.add(
    PlantingNode.parse({
      name: '东侧雨水花园花境',
      outline: [
        [1.4, 4.8],
        [5.2, 4.8],
        [5.2, 7.6],
        [1.4, 7.6],
      ],
      center: [3.3, 6.2],
      pattern: 'drifts',
      ground: 'mulch',
      edging: 'stone',
      seed: 209,
    }),
    site.id,
  )

  b.add(
    HedgeNode.parse({
      name: '庭院内环生态绿篱',
      path: [
        [-10.4, 9.5],
        [-10.4, -7.4],
        [10.4, -7.4],
        [10.4, 9.5],
      ],
      closed: false,
      height: 1.15,
      width: 0.68,
      clip: 0.85,
      leafColor: '#487f31',
      seed: 77,
    }),
    site.id,
  )

  return b.build()
}

function buildEcoCommunity2FPreset(): SceneGraph {
  const b = new GraphBuilder()

  const site = b.add(
    SiteNode.parse({
      name: '双层低碳生态社区模块场地',
      polygon: {
        type: 'polygon',
        points: [
          [-20, -18],
          [20, -18],
          [20, 20],
          [-20, 20],
        ],
      },
      camera: makeCamera([22, 16, 24], [0, 3.2, 0]),
    }),
    null,
  )

  const building = b.add(
    BuildingNode.parse({
      name: '双层零碳社区驿站',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
    }),
    site.id,
  )

  // ========== LEVEL 0 (Ground floor: 12m x 8m, x in [-6, 6], z in [-4, 4]) ==========
  const level0 = b.add(
    LevelNode.parse({
      name: '1F 绿色公共大厅与光储中心',
      level: 0,
      height: 3.2,
      camera: makeCamera([22, 16, 24], [0, 3.2, 0]),
    }),
    building.id,
  )

  b.add(
    SlabNode.parse({
      name: '首层低碳地坪',
      polygon: [
        [-6, -4],
        [6, -4],
        [6, 4],
        [-6, 4],
      ],
      elevation: 0.12,
      thickness: 0.12,
    }),
    level0.id,
  )

  b.add(
    ZoneNode.parse({
      name: '生态公共展厅',
      polygon: [
        [-6, -4],
        [2, -4],
        [2, 4],
        [-6, 4],
      ],
      color: '#10b981',
    }),
    level0.id,
  )
  b.add(
    ZoneNode.parse({
      name: '光储微电网与农产驿站',
      polygon: [
        [2, -4],
        [6, -4],
        [6, 4],
        [2, 4],
      ],
      color: '#0ea5e9',
    }),
    level0.id,
  )

  b.add(SpawnNode.parse({ name: '社区驿站入口', position: [0.2, 0, 10] }), level0.id)

  // Ground floor exterior walls (height 3.2m)
  addWallWithOpenings(b, level0.id, {
    name: '1F 南向展示主墙',
    start: [-6, 4],
    end: [6, 4],
    height: 3.2,
    windows: [
      { name: '展厅全景南窗', u: 2.6, width: 3.2, height: 2.1, sill: 0.45, columns: [0.33, 0.34, 0.33] },
      { name: '驿站南向大窗', u: 9.8, width: 2.6, height: 1.9, sill: 0.65, columns: [0.5, 0.5] },
    ],
    doors: [{ name: '社区驿站主入口', u: 6.2, width: 1.8, height: 2.35, leafCount: 2, glazed: true }],
  })
  addWallWithOpenings(b, level0.id, {
    name: '1F 北向保温外墙',
    start: [6, -4],
    end: [-6, -4],
    height: 3.2,
    windows: [
      { name: '北向对流高窗 1', u: 3.0, width: 1.6, height: 1.0, sill: 1.5, columns: [0.5, 0.5] },
      { name: '北向对流高窗 2', u: 9.0, width: 1.6, height: 1.0, sill: 1.5, columns: [0.5, 0.5] },
    ],
  })
  addWallWithOpenings(b, level0.id, {
    name: '1F 东向外墙',
    start: [6, 4],
    end: [6, -4],
    height: 3.2,
    windows: [
      { name: '东侧采光窗', u: 4.0, width: 2.2, height: 1.65, sill: 0.85, columns: [0.5, 0.5] },
    ],
  })
  addWallWithOpenings(b, level0.id, {
    name: '1F 西向外墙',
    start: [-6, -4],
    end: [-6, 4],
    height: 3.2,
    windows: [
      { name: '西侧遮阳窗', u: 4.0, width: 1.8, height: 1.5, sill: 0.95, columns: [0.5, 0.5] },
    ],
  })
  addWallWithOpenings(b, level0.id, {
    name: '1F 功能分区隔墙',
    start: [2, -4],
    end: [2, 4],
    height: 3.2,
    thickness: 0.18,
    doors: [{ name: '展厅连通门', u: 5.5, width: 1.1, height: 2.2 }],
  })

  // ========== LEVEL 1 (Upper floor: 9m x 7m on west wing x in [-6, 3], z in [-4, 3] + east roof terrace) ==========
  const level1 = b.add(
    LevelNode.parse({
      name: '2F 低碳研学空间与观景露台',
      level: 1,
      height: 2.9,
      camera: makeCamera([22, 16, 24], [0, 4.5, 0]),
    }),
    building.id,
  )

  const level2Roof = b.add(
    LevelNode.parse({
      name: '3F 光伏生态屋面层',
      level: 2,
      height: 2.5,
      camera: makeCamera([25, 18.5, 27], [0, 3.4, 0]),
    }),
    building.id,
  )

  // Interior stair connecting 1F -> 2F
  const stair = b.add(
    StairNode.parse({
      name: '生态木结构室内楼梯',
      position: [-4.6, 0, -2.5],
      rotation: 0,
      stairType: 'straight',
      fromLevelId: level0.id,
      toLevelId: level1.id,
      width: 1.1,
      totalRise: 3.2,
      stepCount: 16,
      railingMode: 'both',
    }),
    level0.id,
  )
  b.add(
    StairSegmentNode.parse({
      name: '主梯段',
      segmentType: 'stair',
      position: [0, 0, 0],
      rotation: 0,
      width: 1.1,
      length: 4.0,
      height: 3.2,
      stepCount: 16,
    }),
    stair.id,
  )

  // Upper floor slab covers full 12m x 8m footprint so east wing forms an open eco-terrace!
  b.add(
    SlabNode.parse({
      name: '二层楼板与观景生态露台',
      polygon: [
        [-6, -4],
        [6, -4],
        [6, 4],
        [-6, 4],
      ],
      elevation: 0.15,
      thickness: 0.18,
    }),
    level1.id,
  )

  b.add(
    ZoneNode.parse({
      name: '低碳共享研学厅',
      polygon: [
        [-6, -4],
        [2.5, -4],
        [2.5, 3.2],
        [-6, 3.2],
      ],
      color: '#14b8a6',
    }),
    level1.id,
  )
  b.add(
    ZoneNode.parse({
      name: '二层生态空中露台',
      polygon: [
        [2.5, -4],
        [6, -4],
        [6, 4],
        [2.5, 4],
      ],
      color: '#84cc16',
    }),
    level1.id,
  )

  // Upper floor walls (x in [-6, 2.5], z in [-4, 3.2], height 2.9m)
  addWallWithOpenings(b, level1.id, {
    name: '2F 南向阳光窗墙',
    start: [-6, 3.2],
    end: [2.5, 3.2],
    height: 2.9,
    windows: [
      { name: '2F 南向宽幅保温窗 1', u: 2.3, width: 2.4, height: 1.65, sill: 0.75, columns: [0.5, 0.5] },
      { name: '2F 南向宽幅保温窗 2', u: 6.1, width: 2.4, height: 1.65, sill: 0.75, columns: [0.5, 0.5] },
    ],
  })
  addWallWithOpenings(b, level1.id, {
    name: '2F 北向外墙',
    start: [2.5, -4],
    end: [-6, -4],
    height: 2.9,
    windows: [
      { name: '2F 北向高窗', u: 4.2, width: 2.0, height: 1.0, sill: 1.3, columns: [0.5, 0.5] },
    ],
  })
  addWallWithOpenings(b, level1.id, {
    name: '2F 露台推拉玻璃墙',
    start: [2.5, 3.2],
    end: [2.5, -4],
    height: 2.9,
    doors: [{ name: '生态露台双开玻璃门', u: 3.6, width: 1.8, height: 2.2, leafCount: 2, glazed: true }],
  })
  addWallWithOpenings(b, level1.id, {
    name: '2F 西向外墙',
    start: [-6, -4],
    end: [-6, 3.2],
    height: 2.9,
    windows: [
      { name: '2F 西向景窗', u: 3.6, width: 1.6, height: 1.4, sill: 0.85, columns: [0.5, 0.5] },
    ],
  })

  // Terrace safety railing fence around east 2F terrace
  b.add(
    FenceNode.parse({
      name: '露台南侧护栏',
      start: [2.5, 3.9],
      end: [5.9, 3.9],
      height: 1.1,
      color: '#475569',
    }),
    level1.id,
  )
  b.add(
    FenceNode.parse({
      name: '露台东侧护栏',
      start: [5.9, 3.9],
      end: [5.9, -3.9],
      height: 1.1,
      color: '#475569',
    }),
    level1.id,
  )
  b.add(
    FenceNode.parse({
      name: '露台北侧护栏',
      start: [5.9, -3.9],
      end: [2.5, -3.9],
      height: 1.1,
      color: '#475569',
    }),
    level1.id,
  )

  // Upper level main solar gable roof (centered at x=-1.75, z=-0.4, width 8.8, depth 7.5)
  const mainRoof = b.add(
    RoofNode.parse({
      name: '二层光伏主坡屋顶',
      position: [-1.75, 0, -0.4],
      rotation: 0,
      support: { kind: 'level' },
    }),
    level2Roof.id,
  )
  const mainRoofSeg = b.add(
    RoofSegmentNode.parse({
      name: '主建筑双坡屋顶',
      position: [0, 0, 0],
      rotation: 0,
      roofType: 'gable',
      width: 8.8,
      depth: 7.5,
      wallHeight: 0.12,
      pitch: 26,
      overhang: 0.55,
      shingleThickness: 0.05,
      fascia: true,
      topMaterialPreset: 'library:roof-slate',
    }),
    mainRoof.id,
  )

  // Primary solar array on south slope (2x7 = 14 modules)
  b.add(
    SolarPanelNode.parse({
      name: '主屋顶南坡光伏阵列 (4.9 kWp)',
      roofSegmentId: mainRoofSeg.id,
      position: [0, 0, 1.9],
      rotation: 0,
      rows: 2,
      columns: 7,
      panelWidth: 1.0,
      panelHeight: 1.65,
      gapX: 0.03,
      gapY: 0.03,
      mountingType: 'flush',
      standoffHeight: 0.06,
    }),
    mainRoofSeg.id,
  )
  // Secondary solar array on north-west half + skylight on north-east half
  b.add(
    SolarPanelNode.parse({
      name: '辅助分布式光伏阵列 (2.1 kWp)',
      roofSegmentId: mainRoofSeg.id,
      position: [-1.8, 0, -1.9],
      rotation: 0,
      rows: 2,
      columns: 3,
      panelWidth: 1.0,
      panelHeight: 1.65,
      gapX: 0.03,
      gapY: 0.03,
      mountingType: 'flush',
      standoffHeight: 0.06,
    }),
    mainRoofSeg.id,
  )
  b.add(
    SkylightNode.parse({
      name: '二层研学采光天窗',
      roofSegmentId: mainRoofSeg.id,
      position: [2.1, 0, -1.85],
      rotation: 0,
      skylightType: 'flat',
      width: 1.3,
      height: 1.5,
    }),
    mainRoofSeg.id,
  )
  b.add(
    RidgeVentNode.parse({
      name: '主屋脊被动通风带',
      roofSegmentId: mainRoofSeg.id,
      position: [0, 0, 0],
      rotation: 0,
      length: 7.8,
      width: 0.34,
      height: 0.11,
      style: 'metal',
    }),
    mainRoofSeg.id,
  )

  const mainEaveZ = 7.5 / 2 + 0.55 - 0.04
  b.add(
    GutterNode.parse({
      name: '南檐雨水收集天沟',
      roofSegmentId: mainRoofSeg.id,
      position: [0, 0, mainEaveZ],
      rotation: 0,
      length: 9.7,
    }),
    mainRoofSeg.id,
  )
  b.add(
    GutterNode.parse({
      name: '北檐雨水收集天沟',
      roofSegmentId: mainRoofSeg.id,
      position: [0, 0, -mainEaveZ],
      rotation: Math.PI,
      length: 9.7,
    }),
    mainRoofSeg.id,
  )

  // Surrounding community pocket-park trees (lightweight 5-tree composition for 60 FPS)
  const parkTrees: Array<{
    name: string
    preset: 'oak' | 'pine' | 'aspen' | 'bush'
    height: number
    pos: [number, number, number]
    rotY: number
  }> = [
    { name: '北侧防风林松 1', preset: 'pine', height: 8.6, pos: [-8.4, 0, -7.0], rotY: 0.5 },
    { name: '北侧防风林松 2', preset: 'pine', height: 8.8, pos: [7.2, 0, -7.0], rotY: 2.3 },
    { name: '西侧广场遮阴大栎', preset: 'oak', height: 7.8, pos: [-9.2, 0, 1.8], rotY: 0.9 },
    { name: '东侧口袋公园白杨', preset: 'aspen', height: 7.2, pos: [9.4, 0, 1.4], rotY: 2.0 },
    { name: '广场入口生态灌木', preset: 'bush', height: 1.65, pos: [-6.8, 0, 7.2], rotY: 0.8 },
  ]
  for (const t of parkTrees) {
    b.add(
      TreeNode.parse({
        name: t.name,
        preset: t.preset,
        size: 'medium',
        height: t.height,
        foliageDensity: 0.72,
        position: t.pos,
        rotation: [0, t.rotY, 0],
      }),
      level0.id,
    )
  }

  b.add(
    LawnNode.parse({
      name: '社区海绵生态草坪',
      outline: [
        [-11.8, -8.8],
        [11.8, -8.8],
        [11.8, 10.2],
        [-11.8, 10.2],
      ],
      height: 0.055,
      density: 16,
      color: '#5a8436',
      wind: 0,
      season: 'summer',
      flowerDensity: 0.22,
      flowers: [
        { species: 'daisy', share: 0.55 },
        { species: 'clover', share: 0.45 },
      ],
      seed: 2027,
    }),
    site.id,
  )

  b.add(
    PlantingNode.parse({
      name: '南入口下沉式雨水花园',
      outline: [
        [-6.5, 5.4],
        [-1.8, 5.4],
        [-1.8, 8.4],
        [-6.5, 8.4],
      ],
      center: [-4.15, 6.9],
      pattern: 'drifts',
      ground: 'mulch',
      edging: 'stone',
      seed: 311,
    }),
    site.id,
  )
  b.add(
    PlantingNode.parse({
      name: '东侧多年生生态花境',
      outline: [
        [2.6, 5.4],
        [7.2, 5.4],
        [7.2, 8.4],
        [2.6, 8.4],
      ],
      center: [4.9, 6.9],
      pattern: 'drifts',
      ground: 'mulch',
      edging: 'stone',
      seed: 412,
    }),
    site.id,
  )

  b.add(
    HedgeNode.parse({
      name: '社区生态绿篱围界',
      path: [
        [-12.8, 10.6],
        [-12.8, -9.2],
        [12.8, -9.2],
        [12.8, 10.6],
      ],
      closed: false,
      height: 1.25,
      width: 0.75,
      clip: 0.9,
      leafColor: '#457c30',
      seed: 91,
    }),
    site.id,
  )

  return b.build()
}

function buildBaselineRetrofitPreset(): SceneGraph {
  const b = new GraphBuilder()

  const site = b.add(
    SiteNode.parse({
      name: '待改造老旧农宅场地（基线）',
      polygon: {
        type: 'polygon',
        points: [
          [-16, -15],
          [16, -15],
          [16, 16],
          [-16, 16],
        ],
      },
      camera: makeCamera([17, 12.5, 19.5], [0, 1.8, 0]),
    }),
    null,
  )

  const building = b.add(
    BuildingNode.parse({
      name: '待改造传统农宅',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
    }),
    site.id,
  )

  const level0 = b.add(
    LevelNode.parse({
      name: '现状首层（改造前）',
      level: 0,
      height: 2.9,
      camera: makeCamera([17, 12.5, 19.5], [0, 1.8, 0]),
    }),
    building.id,
  )

  const roofLevel = b.add(
    LevelNode.parse({
      name: '既有屋面层',
      level: 1,
      height: 2.2,
      camera: makeCamera([17, 14, 19.5], [0, 3.2, 0]),
    }),
    building.id,
  )

  b.add(SpawnNode.parse({ name: '农宅入口', position: [0, 0, 8.5] }), level0.id)

  // Plain 9m x 6.5m footprint (x in [-4.5, 4.5], z in [-3.25, 3.25])
  b.add(
    SlabNode.parse({
      name: '现状混凝土地坪',
      polygon: [
        [-4.5, -3.25],
        [4.5, -3.25],
        [4.5, 3.25],
        [-4.5, 3.25],
      ],
      elevation: 0.08,
      thickness: 0.08,
    }),
    level0.id,
  )

  b.add(
    ZoneNode.parse({
      name: '老旧堂屋与卧室',
      polygon: [
        [-4.5, -3.25],
        [4.5, -3.25],
        [4.5, 3.25],
        [-4.5, 3.25],
      ],
      color: '#94a3b8',
    }),
    level0.id,
  )

  // Plain walls with small inefficient windows and no eco features
  addWallWithOpenings(b, level0.id, {
    name: '南外墙',
    start: [-4.5, 3.25],
    end: [4.5, 3.25],
    height: 2.9,
    windows: [
      { name: '旧式小窗 1', u: 2.0, width: 1.05, height: 1.1, sill: 1.05, columns: [1] },
      { name: '旧式小窗 2', u: 7.0, width: 1.05, height: 1.1, sill: 1.05, columns: [1] },
    ],
    doors: [{ name: '传统木门', u: 4.5, width: 1.0, height: 2.05 }],
  })
  addWallWithOpenings(b, level0.id, {
    name: '北外墙',
    start: [4.5, -3.25],
    end: [-4.5, -3.25],
    height: 2.9,
  })
  addWallWithOpenings(b, level0.id, {
    name: '东外墙',
    start: [4.5, 3.25],
    end: [4.5, -3.25],
    height: 2.9,
  })
  addWallWithOpenings(b, level0.id, {
    name: '西外墙',
    start: [-4.5, -3.25],
    end: [-4.5, 3.25],
    height: 2.9,
  })

  // Bare gable roof (no solar panels, no gutters, no vents, no skylight)
  const roof = b.add(
    RoofNode.parse({
      name: '既有坡屋顶（待改造）',
      position: [0, 0, 0],
      rotation: 0,
      support: { kind: 'level' },
    }),
    roofLevel.id,
  )
  b.add(
    RoofSegmentNode.parse({
      name: '既有屋面段',
      position: [0, 0, 0],
      rotation: 0,
      roofType: 'gable',
      width: 9.2,
      depth: 6.7,
      wallHeight: 0.12,
      pitch: 28,
      overhang: 0.4,
      shingleThickness: 0.05,
      fascia: true,
    }),
    roof.id,
  )

  return b.build()
}

export function buildEcoPresetGraph(id: EcoPresetId): SceneGraph {
  switch (id) {
    case 'rural-zero-carbon':
      return buildRuralZeroCarbonPreset()
    case 'eco-community-2f':
      return buildEcoCommunity2FPreset()
    case 'baseline-retrofit':
      return buildBaselineRetrofitPreset()
  }
}

export function getEcoPresetMeta(id: EcoPresetId): EcoPresetMeta {
  return ECO_PRESETS.find((p) => p.id === id) ?? ECO_PRESETS[0]!
}
