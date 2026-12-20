import {
  type AnyNode,
  type AnyNodeId,
  GutterNode,
  type LevelNode,
  RidgeVentNode,
  RoofNode,
  RoofSegmentNode,
  runAsSingleSceneHistoryStep,
  type SiteNode,
  SkylightNode,
  SolarPanelNode,
  useScene,
  type WallNode,
} from '@aedifex/core'
import { HedgeNode, LawnNode, PlantingNode, TreeNode } from '@aedifex/core/schema/nature'
import { useViewer } from '@aedifex/viewer'

export type EcoGrade = 'A+' | 'A' | 'B' | 'C'

export interface EcoSuggestion {
  id: string
  title: string
  detail: string
  impact: string
  action?: 'solar' | 'passive' | 'trees' | 'garden'
}

export interface EcoSceneMetrics {
  /** Composite 0–100 score */
  score: number
  grade: EcoGrade
  gradeLabel: string
  /** Sub-scores (0–100) */
  scores: {
    energy: number
    ecology: number
    passive: number
    rainwater: number
  }
  /** Geometry & architecture summary */
  levelCount: number
  floorAreaM2: number
  roofAreaM2: number
  wallLengthM: number
  /** Solar photovoltaic metrics */
  solarArrayCount: number
  solarModuleCount: number
  solarAreaM2: number
  solarCapacityKw: number
  annualSolarKwh: number
  annualSolarCo2Kg: number
  /** Ecology & greenery metrics */
  treeCount: number
  lawnAreaM2: number
  plantingAreaM2: number
  hedgeLengthM: number
  totalGreenAreaM2: number
  greenRatioPct: number
  annualGreenCo2Kg: number
  /** Rainwater harvesting metrics */
  gutterCount: number
  gutterLengthM: number
  annualRainwaterM3: number
  /** Passive daylighting & ventilation */
  windowCount: number
  skylightCount: number
  ventCount: number
  windowAreaM2: number
  windowWallRatioPct: number
  /** Totals & economic estimate */
  annualTotalCo2Kg: number
  annualElectricitySavingsRmb: number
  estimatedCapexRmb: number
  paybackYears: number | null
  /** Live actionable recommendations */
  suggestions: EcoSuggestion[]
}

/**
 * Standard calculation constants transparently disclosed in the Eco Studio panel.
 * - PV efficiency: 210 W/m² (mainstream N-type monocrystalline module)
 * - Effective annual full-load hours: 1,320 h/yr (North/Central China residential reference)
 * - Grid emission factor: 0.5568 kg CO₂/kWh (China national power grid average reference)
 * - Residential tariff reference: 0.56 RMB/kWh
 * - Annual rainfall reference: 650 mm/yr, runoff capture efficiency 0.80 when guttered
 */
export const ECO_ASSUMPTIONS = {
  pvPowerDensityKwPerM2: 0.21,
  pvAnnualEquivalentHours: 1320,
  gridCo2KgPerKwh: 0.5568,
  electricityPriceRmbPerKwh: 0.56,
  annualRainfallM: 0.65,
  gutterRunoffEfficiency: 0.8,
  treeCo2KgPerYearBase: 22,
  lawnCo2KgPerM2Year: 1.6,
  plantingCo2KgPerM2Year: 2.8,
  hedgeCo2KgPerMYear: 3.4,
} as const

function polygonArea(points: ReadonlyArray<readonly [number, number]> | undefined): number {
  if (!points || points.length < 3) return 0
  let sum = 0
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!
    const b = points[(i + 1) % points.length]!
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(sum) * 0.5
}

function polylineLength(
  points: ReadonlyArray<readonly [number, number]> | undefined,
  closed = false,
): number {
  if (!points || points.length < 2) return 0
  let total = 0
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!
    const b = points[i]!
    total += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  if (closed && points.length > 2) {
    const first = points[0]!
    const last = points[points.length - 1]!
    total += Math.hypot(first[0] - last[0], first[1] - last[1])
  }
  return total
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function analyzeEcoScene(nodes: Record<string, AnyNode>): EcoSceneMetrics {
  const list = Object.values(nodes).filter((n) => n && n.visible !== false)

  let levelCount = 0
  let slabAreaM2 = 0
  let zoneAreaM2 = 0
  let siteAreaM2 = 0
  let roofAreaM2 = 0
  let wallLengthM = 0
  let wallAreaM2 = 0

  let solarArrayCount = 0
  let solarModuleCount = 0
  let solarAreaM2 = 0

  let treeCount = 0
  let treeCanopyAreaM2 = 0
  let treeCarbonKg = 0
  let lawnAreaM2 = 0
  let plantingAreaM2 = 0
  let hedgeLengthM = 0
  let hedgeAreaM2 = 0

  let gutterCount = 0
  let gutterLengthM = 0

  let windowCount = 0
  let skylightCount = 0
  let ventCount = 0
  let windowAreaM2 = 0

  const walledLevelIds = new Set<string>()
  for (const node of list) {
    if (node.type === 'wall' && node.parentId) walledLevelIds.add(node.parentId)
  }

  for (const node of list) {
    const raw = node as Record<string, unknown>
    const type = String(raw.type ?? '')

    if (type === 'site') {
      const polygon = (raw.polygon as { points?: Array<[number, number]> } | undefined)?.points
      siteAreaM2 = Math.max(siteAreaM2, polygonArea(polygon))
    } else if (type === 'level') {
      if (walledLevelIds.size === 0 || walledLevelIds.has(node.id)) levelCount += 1
    } else if (type === 'slab') {
      const poly = raw.polygon as Array<[number, number]> | undefined
      slabAreaM2 += polygonArea(poly)
    } else if (type === 'zone') {
      const poly = raw.polygon as Array<[number, number]> | undefined
      zoneAreaM2 += polygonArea(poly)
    } else if (type === 'wall') {
      const start = raw.start as [number, number] | undefined
      const end = raw.end as [number, number] | undefined
      if (start && end) {
        const len = Math.hypot(end[0] - start[0], end[1] - start[1])
        const h = typeof raw.height === 'number' && raw.height > 0 ? raw.height : 2.8
        wallLengthM += len
        wallAreaM2 += len * h
      }
    } else if (type === 'roof-segment') {
      const width = typeof raw.width === 'number' ? raw.width : 8
      const depth = typeof raw.depth === 'number' ? raw.depth : 6
      roofAreaM2 += Math.max(0, width * depth)
    } else if (type === 'solar-panel') {
      const rows = typeof raw.rows === 'number' ? raw.rows : 2
      const cols = typeof raw.columns === 'number' ? raw.columns : 3
      const pw = typeof raw.panelWidth === 'number' ? raw.panelWidth : 1.0
      const ph = typeof raw.panelHeight === 'number' ? raw.panelHeight : 1.65
      solarArrayCount += 1
      solarModuleCount += rows * cols
      solarAreaM2 += rows * cols * pw * ph
    } else if (type === 'gutter') {
      gutterCount += 1
      gutterLengthM += typeof raw.length === 'number' ? raw.length : 2
    } else if (type === 'window') {
      const w = typeof raw.width === 'number' ? raw.width : 1.5
      const h = typeof raw.height === 'number' ? raw.height : 1.5
      windowCount += 1
      windowAreaM2 += w * h
    } else if (type === 'skylight') {
      const w = typeof raw.width === 'number' ? raw.width : 0.9
      const h = typeof raw.height === 'number' ? raw.height : 1.2
      skylightCount += 1
      windowAreaM2 += w * h
    } else if (
      type === 'ridge-vent' ||
      type === 'box-vent' ||
      type === 'turbine-vent' ||
      type === 'eyebrow-vent'
    ) {
      ventCount += 1
    } else if (type === 'trees:tree') {
      const preset = String(raw.preset ?? 'oak')
      const height = typeof raw.height === 'number' ? raw.height : 6
      const factor = preset === 'bush' ? 0.35 : preset === 'trellis' ? 0.45 : clamp(height / 6.5, 0.5, 1.8)
      treeCount += 1
      treeCanopyAreaM2 += preset === 'bush' ? 3.2 : Math.PI * Math.pow(Math.max(1.2, height * 0.32), 2)
      treeCarbonKg += ECO_ASSUMPTIONS.treeCo2KgPerYearBase * factor
    } else if (type === 'trees:lawn') {
      const outline = raw.outline as Array<[number, number]> | undefined
      lawnAreaM2 += polygonArea(outline)
    } else if (type === 'trees:planting') {
      const outline = raw.outline as Array<[number, number]> | undefined
      const area = outline ? polygonArea(outline) : typeof raw.area === 'number' ? raw.area : 0
      plantingAreaM2 += area
    } else if (type === 'trees:hedge') {
      const path = raw.path as Array<[number, number]> | undefined
      const closed = raw.closed === true
      const width = typeof raw.width === 'number' ? raw.width : 0.7
      const len = polylineLength(path, closed)
      hedgeLengthM += len
      hedgeAreaM2 += len * width
    } else if (type === 'item') {
      const asset = raw.asset as { category?: string; id?: string } | undefined
      const id = String(asset?.id ?? raw.name ?? '').toLowerCase()
      if (id.includes('window')) {
        windowCount += 1
        windowAreaM2 += 2.2
      } else if (id.includes('tree') || id.includes('plant')) {
        treeCount += 1
        treeCanopyAreaM2 += 4.5
        treeCarbonKg += 10
      }
    }
  }

  const floorAreaM2 = slabAreaM2 > 0 ? slabAreaM2 : zoneAreaM2 > 0 ? zoneAreaM2 : roofAreaM2
  const effectiveSiteArea = Math.max(siteAreaM2 > 0 ? siteAreaM2 : 400, floorAreaM2 * 2.2, 220)

  // Solar photovoltaic calculation
  const solarCapacityKw = solarAreaM2 * ECO_ASSUMPTIONS.pvPowerDensityKwPerM2
  const annualSolarKwh = solarCapacityKw * ECO_ASSUMPTIONS.pvAnnualEquivalentHours
  const annualSolarCo2Kg = annualSolarKwh * ECO_ASSUMPTIONS.gridCo2KgPerKwh

  // Ecology & carbon sink calculation
  const groundGreenAreaM2 = lawnAreaM2 + plantingAreaM2 + hedgeAreaM2
  const totalGreenAreaM2 = groundGreenAreaM2 + treeCanopyAreaM2 * 0.55
  const openYardArea = Math.max(effectiveSiteArea - floorAreaM2 * 0.75, 120)
  const greenRatioPct = clamp((totalGreenAreaM2 / openYardArea) * 100, 0, 100)
  const annualGreenCo2Kg =
    treeCarbonKg +
    lawnAreaM2 * ECO_ASSUMPTIONS.lawnCo2KgPerM2Year +
    plantingAreaM2 * ECO_ASSUMPTIONS.plantingCo2KgPerM2Year +
    hedgeLengthM * ECO_ASSUMPTIONS.hedgeCo2KgPerMYear

  // Rainwater harvesting calculation
  const catchmentM2 = roofAreaM2 > 0 ? roofAreaM2 : floorAreaM2
  const expectedEaveM = Math.max(8, Math.sqrt(Math.max(catchmentM2, 25)) * 2)
  const gutterCoverage = gutterCount > 0 ? clamp(gutterLengthM / expectedEaveM, 0.35, 1) : 0
  const annualRainwaterM3 =
    catchmentM2 * ECO_ASSUMPTIONS.annualRainfallM * ECO_ASSUMPTIONS.gutterRunoffEfficiency * gutterCoverage

  // Passive daylighting & natural ventilation
  const windowWallRatioPct = wallAreaM2 > 0 ? clamp((windowAreaM2 / wallAreaM2) * 100, 0, 75) : 0
  // Ideal residential WWR for passive solar & insulation balance is ~18%–35%
  let wwrScore = 20
  if (windowWallRatioPct >= 16 && windowWallRatioPct <= 38) {
    wwrScore = 62
  } else if (windowWallRatioPct >= 10 && windowWallRatioPct < 16) {
    wwrScore = 44
  } else if (windowWallRatioPct > 38) {
    wwrScore = 48
  } else if (windowCount > 0) {
    wwrScore = 30
  }
  const passiveScore = clamp(
    Math.round(wwrScore + Math.min(20, skylightCount * 15) + Math.min(20, ventCount * 18)),
    0,
    100,
  )

  // Sub-scores (0–100)
  const targetSolarKw = Math.max(3.5, (catchmentM2 || 55) * 0.085)
  const energyScore =
    solarCapacityKw <= 0
      ? 12
      : clamp(Math.round(28 + (solarCapacityKw / targetSolarKw) * 72), 0, 100)

  const ecologyScore = clamp(
    Math.round(
      Math.min(42, treeCount * 8) +
        Math.min(34, greenRatioPct * 0.72) +
        (plantingAreaM2 > 1 ? 14 : 0) +
        (hedgeLengthM > 2 ? 10 : 0),
    ),
    0,
    100,
  )

  const rainwaterScore =
    gutterCount === 0
      ? 14
      : clamp(Math.round(32 + gutterCoverage * 54 + (plantingAreaM2 > 2 ? 14 : 0)), 0, 100)

  const score = clamp(
    Math.round(
      energyScore * 0.38 + ecologyScore * 0.28 + passiveScore * 0.18 + rainwaterScore * 0.16,
    ),
    0,
    100,
  )

  let grade: EcoGrade = 'C'
  let gradeLabel = '待低碳改造'
  if (score >= 85) {
    grade = 'A+'
    gradeLabel = '零碳示范级'
  } else if (score >= 70) {
    grade = 'A'
    gradeLabel = '高星绿色级'
  } else if (score >= 52) {
    grade = 'B'
    gradeLabel = '低碳达标级'
  }

  const annualTotalCo2Kg = annualSolarCo2Kg + annualGreenCo2Kg
  const annualElectricitySavingsRmb = annualSolarKwh * ECO_ASSUMPTIONS.electricityPriceRmbPerKwh
  const estimatedCapexRmb =
    solarCapacityKw * 3400 +
    gutterLengthM * 140 +
    skylightCount * 2200 +
    ventCount * 950 +
    treeCount * 380 +
    lawnAreaM2 * 45 +
    plantingAreaM2 * 110 +
    hedgeLengthM * 95
  const annualCombinedBenefitRmb = annualElectricitySavingsRmb + annualRainwaterM3 * 4.5
  const paybackYears =
    estimatedCapexRmb > 0 && annualCombinedBenefitRmb > 100
      ? round1(estimatedCapexRmb / annualCombinedBenefitRmb)
      : null

  const suggestions: EcoSuggestion[] = []
  if (solarArrayCount === 0) {
    suggestions.push({
      id: 'add-solar',
      title: '屋顶尚未部署分布式光伏阵列',
      detail: '可在南向坡屋顶加装单晶硅光伏阵列，直接抵消住宅日间用电并大幅减碳。',
      impact: '+25~35 绿构分 · 年发电约 4,000~7,000 kWh',
      action: 'solar',
    })
  }
  if (gutterCount === 0 || ventCount === 0 || skylightCount === 0) {
    suggestions.push({
      id: 'add-passive',
      title: '缺少雨水集蓄天沟或屋脊被动通风',
      detail: '增设双侧屋檐天沟、屋脊通风带与采光天窗，降低夏季空调负荷并收集屋面雨水。',
      impact: '+15~22 绿构分 · 年集蓄雨水约 25~45 m³',
      action: 'passive',
    })
  }
  if (treeCount < 3) {
    suggestions.push({
      id: 'add-trees',
      title: '庭院防风遮阴乔木密度偏低',
      detail: '北侧种植常绿松柏挡寒风、东西侧种植落叶乔木夏季遮阴，可显著改善微气候。',
      impact: '+10~18 绿构分 · 增强庭院固碳与微气候调节',
      action: 'trees',
    })
  }
  if (lawnAreaM2 < 10 || plantingAreaM2 < 2) {
    suggestions.push({
      id: 'add-garden',
      title: '硬化地表偏多，建议构建海绵生态花境',
      detail: '铺设透水生态草坪、多年生雨水花园与生态绿篱，减少径流并提升生物多样性。',
      impact: '+12~20 绿构分 · 提升下垫面海绵渗透率',
      action: 'garden',
    })
  }

  return {
    score,
    grade,
    gradeLabel,
    scores: {
      energy: energyScore,
      ecology: ecologyScore,
      passive: passiveScore,
      rainwater: rainwaterScore,
    },
    levelCount,
    floorAreaM2: round1(floorAreaM2),
    roofAreaM2: round1(roofAreaM2),
    wallLengthM: round1(wallLengthM),
    solarArrayCount,
    solarModuleCount,
    solarAreaM2: round1(solarAreaM2),
    solarCapacityKw: round1(solarCapacityKw),
    annualSolarKwh: Math.round(annualSolarKwh),
    annualSolarCo2Kg: Math.round(annualSolarCo2Kg),
    treeCount,
    lawnAreaM2: round1(lawnAreaM2),
    plantingAreaM2: round1(plantingAreaM2),
    hedgeLengthM: round1(hedgeLengthM),
    totalGreenAreaM2: round1(totalGreenAreaM2),
    greenRatioPct: round1(greenRatioPct),
    annualGreenCo2Kg: Math.round(annualGreenCo2Kg),
    gutterCount,
    gutterLengthM: round1(gutterLengthM),
    annualRainwaterM3: round1(annualRainwaterM3),
    windowCount,
    skylightCount,
    ventCount,
    windowAreaM2: round1(windowAreaM2),
    windowWallRatioPct: round1(windowWallRatioPct),
    annualTotalCo2Kg: Math.round(annualTotalCo2Kg),
    annualElectricitySavingsRmb: Math.round(annualElectricitySavingsRmb),
    estimatedCapexRmb: Math.round(estimatedCapexRmb),
    paybackYears,
    suggestions,
  }
}

// ============================================================================
// Live 1-Click 3D Eco-Retrofit Actions (mutates live useScene store with Undo)
// ============================================================================

export interface RetrofitActionResult {
  ok: boolean
  addedCount: number
  message: string
}

interface BuildingBounds {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  centerX: number
  centerZ: number
  width: number
  depth: number
}

function computeBuildingBounds(nodes: Record<string, AnyNode>): BuildingBounds {
  let minX = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let minZ = Number.POSITIVE_INFINITY
  let maxZ = Number.NEGATIVE_INFINITY

  const include = (x: number, z: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minZ = Math.min(minZ, z)
    maxZ = Math.max(maxZ, z)
  }

  for (const node of Object.values(nodes)) {
    if (!node || node.visible === false) continue
    if (node.type === 'wall') {
      const wall = node as WallNode
      include(wall.start[0], wall.start[1])
      include(wall.end[0], wall.end[1])
    } else if (node.type === 'slab') {
      const slab = node as { polygon?: Array<[number, number]> }
      for (const pt of slab.polygon ?? []) include(pt[0], pt[1])
    }
  }

  if (!Number.isFinite(minX)) {
    minX = -5
    maxX = 5
    minZ = -3.5
    maxZ = 3.5
  }

  return {
    minX,
    maxX,
    minZ,
    maxZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    width: Math.max(4, maxX - minX),
    depth: Math.max(4, maxZ - minZ),
  }
}

function findPrimarySiteAndLevels(nodes: Record<string, AnyNode>): {
  site: SiteNode | null
  groundLevel: LevelNode | null
  topLevel: LevelNode | null
} {
  const list = Object.values(nodes)
  const site = (list.find((n) => n.type === 'site') as SiteNode | undefined) ?? null
  const levels = list
    .filter((n): n is LevelNode => n.type === 'level')
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0))
  return {
    site,
    groundLevel: levels[0] ?? null,
    topLevel: levels[levels.length - 1] ?? null,
  }
}

function ensureRoofSegment(): RoofSegmentNode | null {
  const state = useScene.getState()
  const existingSegments = Object.values(state.nodes).filter(
    (n): n is RoofSegmentNode => n.type === 'roof-segment' && n.visible !== false,
  )
  if (existingSegments.length > 0) {
    // Pick the largest segment by footprint area
    return existingSegments.sort((a, b) => b.width * b.depth - a.width * a.depth)[0]!
  }

  const { topLevel } = findPrimarySiteAndLevels(state.nodes)
  if (!topLevel) return null

  const bounds = computeBuildingBounds(state.nodes)
  const roofY = topLevel.children?.some((id) => state.nodes[id]?.type === 'wall') ? 3.0 : 0
  const roof = RoofNode.parse({
    name: '生态坡屋顶',
    position: [bounds.centerX, roofY, bounds.centerZ],
    rotation: 0,
    support: { kind: 'level' },
  })
  state.createNode(roof as unknown as AnyNode, topLevel.id as AnyNodeId)

  const segment = RoofSegmentNode.parse({
    name: '主屋顶段',
    position: [0, 0, 0],
    rotation: 0,
    roofType: 'gable',
    width: Math.max(6, Math.round(bounds.width * 10) / 10),
    depth: Math.max(5, Math.round(bounds.depth * 10) / 10),
    wallHeight: 0.12,
    pitch: 28,
    overhang: 0.45,
    shingleThickness: 0.05,
    fascia: true,
    topMaterialPreset: 'library:roof-slate',
  })
  state.createNode(segment as unknown as AnyNode, roof.id as AnyNodeId)
  state.dirtyNodes.add(roof.id as AnyNodeId)
  return segment
}

/**
 * 1-Click Retrofit #1: Mount real 3D photovoltaic solar panel array on the roof slope.
 */
function installSolarArray(): RetrofitActionResult {
  const segment = ensureRoofSegment()
  if (!segment) {
    return { ok: false, addedCount: 0, message: '当前场景没有建筑楼层，请先载入模板或绘制建筑。' }
  }

  const state = useScene.getState()
  const existingOnSegment = Object.values(state.nodes).find(
    (n): n is SolarPanelNode =>
      n.type === 'solar-panel' && (n.roofSegmentId === segment.id || n.parentId === segment.id),
  )

  if (existingOnSegment) {
    return { ok: true, addedCount: 0, message: '主屋面已安装光伏阵列。' }
  }

  const halfD = Math.max(2, segment.depth / 2)
  const pitchRad = ((segment.pitch ?? 28) * Math.PI) / 180
  const cosPitch = Math.max(0.4, Math.cos(pitchRad))
  const slopedRun = ((segment.roofType === 'shed' ? segment.depth : halfD) + (segment.overhang ?? 0.3)) / cosPitch
  const cols = clamp(Math.floor((segment.width - 1.0) / 1.04), 3, 7)
  const rows = clamp(Math.floor((slopedRun - 0.5) / 1.68), 1, 2)

  const panel = SolarPanelNode.parse({
    name: '南坡分布式光伏阵列',
    roofSegmentId: segment.id,
    position: [0, 0, Math.max(0.9, halfD * 0.48)],
    rotation: 0,
    rows,
    columns: cols,
    panelWidth: 1.0,
    panelHeight: 1.65,
    gapX: 0.03,
    gapY: 0.03,
    mountingType: segment.roofType === 'flat' ? 'tilted' : 'flush',
    tiltAngle: 24,
    standoffHeight: 0.06,
  })

  state.createNode(panel as unknown as AnyNode, segment.id as AnyNodeId)
  state.dirtyNodes.add(segment.id as AnyNodeId)
  const { topLevel } = findPrimarySiteAndLevels(state.nodes)
  if (topLevel) {
    useViewer.getState().setSelection({ levelId: topLevel.id })
  }

  const kw = round1(rows * cols * 1.65 * ECO_ASSUMPTIONS.pvPowerDensityKwPerM2)
  return {
    ok: true,
    addedCount: 1,
    message: `已安装 ${rows * cols} 块光伏组件，约 ${kw} kWp。`,
  }
}

/**
 * 1-Click Retrofit #2: Add dual rainwater gutters, ridge ventilation strip, and roof skylight.
 */
function installPassiveRoof(): RetrofitActionResult {
  const segment = ensureRoofSegment()
  if (!segment) {
    return { ok: false, addedCount: 0, message: '当前场景没有建筑楼层，请先载入模板或绘制建筑。' }
  }

  const state = useScene.getState()
  const children = Object.values(state.nodes).filter(
    (n) => n.parentId === segment.id || (n as { roofSegmentId?: string }).roofSegmentId === segment.id,
  )

  let added = 0
  const halfD = segment.depth / 2
  const overhang = segment.overhang ?? 0.3
  const eaveZ = Math.max(halfD, halfD + overhang - 0.04)
  const gutterLen = Math.max(3, Math.round((segment.width + overhang * 1.6) * 10) / 10)

  const existingGutters = children.filter((n) => n.type === 'gutter')
  if (existingGutters.length === 0) {
    const frontGutter = GutterNode.parse({
      name: '南檐雨水集蓄天沟',
      roofSegmentId: segment.id,
      position: [0, 0, eaveZ],
      rotation: 0,
      length: gutterLen,
    })
    state.createNode(frontGutter as unknown as AnyNode, segment.id as AnyNodeId)
    added += 1

    if (segment.roofType !== 'shed') {
      const backGutter = GutterNode.parse({
        name: '北檐雨水集蓄天沟',
        roofSegmentId: segment.id,
        position: [0, 0, -eaveZ],
        rotation: Math.PI,
        length: gutterLen,
      })
      state.createNode(backGutter as unknown as AnyNode, segment.id as AnyNodeId)
      added += 1
    }
  }

  const existingVents = children.filter((n) => n.type === 'ridge-vent')
  if (existingVents.length === 0 && segment.roofType !== 'flat' && segment.roofType !== 'shed') {
    const ridgeVent = RidgeVentNode.parse({
      name: '屋脊被动拔风通风带',
      roofSegmentId: segment.id,
      position: [0, 0, 0],
      rotation: 0,
      length: Math.max(2.4, Math.round((segment.width - 1.2) * 10) / 10),
      width: 0.32,
      height: 0.11,
      style: 'metal',
    })
    state.createNode(ridgeVent as unknown as AnyNode, segment.id as AnyNodeId)
    added += 1
  }

  const existingSkylights = children.filter((n) => n.type === 'skylight')
  if (existingSkylights.length === 0) {
    const skylight = SkylightNode.parse({
      name: '自然采光节能天窗',
      roofSegmentId: segment.id,
      position: [0, 0, segment.roofType === 'shed' ? 0 : -Math.max(1.0, halfD * 0.45)],
      rotation: 0,
      skylightType: 'flat',
      width: 1.15,
      height: 1.4,
    })
    state.createNode(skylight as unknown as AnyNode, segment.id as AnyNodeId)
    added += 1
  }

  if (added === 0) {
    return {
      ok: true,
      addedCount: 0,
      message: '屋顶雨水天沟、屋脊通风与采光天窗均已配置完成。',
    }
  }

  state.dirtyNodes.add(segment.id as AnyNodeId)
  const { topLevel } = findPrimarySiteAndLevels(state.nodes)
  if (topLevel) useViewer.getState().setSelection({ levelId: topLevel.id })
  return { ok: true, addedCount: added, message: `已添加 ${added} 项屋面构件。` }
}

/**
 * 1-Click Retrofit #3: Plant procedural 3D trees around building perimeter (windbreak + shade).
 */
function plantTrees(): RetrofitActionResult {
  const state = useScene.getState()
  const { groundLevel } = findPrimarySiteAndLevels(state.nodes)
  if (!groundLevel) {
    return { ok: false, addedCount: 0, message: '未找到首层节点，无法种植庭院乔木。' }
  }

  const existingTrees = Object.values(state.nodes).filter(
    (n) => (n.type as string) === 'trees:tree',
  )
  const bounds = computeBuildingBounds(state.nodes)

  const candidates: Array<{
    name: string
    preset: 'oak' | 'pine' | 'aspen' | 'ash' | 'bush'
    size: 'small' | 'medium' | 'large'
    height: number
    pos: [number, number, number]
    rotY: number
  }> = [
    // North windbreak evergreen pines (compact 5-tree layout for smooth 60 FPS)
    {
      name: '北侧防风松柏 1',
      preset: 'pine',
      size: 'medium',
      height: 7.4,
      pos: [bounds.minX - 2.4, 0, bounds.minZ - 3.2],
      rotY: 0.4,
    },
    {
      name: '北侧防风松柏 2',
      preset: 'pine',
      size: 'medium',
      height: 7.6,
      pos: [bounds.maxX + 2.4, 0, bounds.minZ - 3.2],
      rotY: 2.6,
    },
    // West & East summer shade deciduous trees
    {
      name: '西侧遮阴栎树',
      preset: 'oak',
      size: 'medium',
      height: 6.6,
      pos: [bounds.minX - 3.8, 0, bounds.centerZ + 1.0],
      rotY: 1.1,
    },
    {
      name: '东侧生态白杨',
      preset: 'aspen',
      size: 'medium',
      height: 6.2,
      pos: [bounds.maxX + 3.8, 0, bounds.centerZ + 0.8],
      rotY: 2.3,
    },
    // South courtyard low ornamental bush
    {
      name: '前院生态灌木',
      preset: 'bush',
      size: 'medium',
      height: 1.6,
      pos: [bounds.minX - 1.6, 0, bounds.maxZ + 2.8],
      rotY: 0.7,
    },
  ]

  // Avoid stacking on already-existing trees within 2.2m
  const existingCoords = existingTrees.map((t) => {
    const p = (t as { position?: [number, number, number] }).position ?? [0, 0, 0]
    return [p[0], p[2]] as const
  })

  let added = 0
  for (const item of candidates) {
    const tooClose = existingCoords.some(
      ([ex, ez]) => Math.hypot(ex - item.pos[0], ez - item.pos[2]) < 2.2,
    )
    if (tooClose) continue
    const tree = TreeNode.parse({
      name: item.name,
      preset: item.preset,
      size: item.size,
      height: item.height,
      foliageDensity: 0.72,
      position: item.pos,
      rotation: [0, item.rotY, 0],
    })
    state.createNode(tree as unknown as AnyNode, groundLevel.id as AnyNodeId)
    added += 1
  }

  if (added === 0) {
    return {
      ok: true,
      addedCount: 0,
      message: '庭院防风与遮阴乔木群落已配置完毕，您也可在「建造」面板手动点种更多树种。',
    }
  }

  return {
    ok: true,
    addedCount: added,
    message: `已在建筑周边种植 ${added} 株树木。`,
  }
}

/**
 * 1-Click Retrofit #4: Add sponge courtyard lawn, perennial rain garden beds, and ecological hedge.
 */
function plantGarden(): RetrofitActionResult {
  const state = useScene.getState()
  const { site } = findPrimarySiteAndLevels(state.nodes)
  if (!site) {
    return { ok: false, addedCount: 0, message: '未找到场地节点（Site），无法铺设海绵生态庭院。' }
  }

  const bounds = computeBuildingBounds(state.nodes)
  const existingLawns = Object.values(state.nodes).filter(
    (n) => (n.type as string) === 'trees:lawn',
  )
  const existingPlantings = Object.values(state.nodes).filter(
    (n) => (n.type as string) === 'trees:planting',
  )
  const existingHedges = Object.values(state.nodes).filter(
    (n) => (n.type as string) === 'trees:hedge',
  )

  let added = 0

  if (existingLawns.length === 0) {
    const padX = 5.4
    const padNorth = 4.6
    const padSouth = 5.8
    const lawn = LawnNode.parse({
      name: '海绵透水生态草坪',
      outline: [
        [bounds.minX - padX, bounds.minZ - padNorth],
        [bounds.maxX + padX, bounds.minZ - padNorth],
        [bounds.maxX + padX, bounds.maxZ + padSouth],
        [bounds.minX - padX, bounds.maxZ + padSouth],
      ],
      height: 0.055,
      density: 16,
      color: '#5c8234',
      wind: 0,
      season: 'summer',
      flowerDensity: 0.25,
      flowers: [
        { species: 'daisy', share: 0.6 },
        { species: 'clover', share: 0.4 },
      ],
      seed: 2026,
    })
    state.createNode(lawn as unknown as AnyNode, site.id as AnyNodeId)
    added += 1
  }

  if (existingPlantings.length === 0) {
    // Two rain-garden perennial beds flanking the south courtyard approach
    const leftBed = PlantingNode.parse({
      name: '西侧雨水花园花境',
      outline: [
        [bounds.minX - 0.4, bounds.maxZ + 1.2],
        [bounds.centerX - 1.3, bounds.maxZ + 1.2],
        [bounds.centerX - 1.3, bounds.maxZ + 3.6],
        [bounds.minX - 0.4, bounds.maxZ + 3.6],
      ],
      center: [(bounds.minX - 0.4 + bounds.centerX - 1.3) / 2, bounds.maxZ + 2.4],
      pattern: 'drifts',
      ground: 'mulch',
      edging: 'stone',
      seed: 108,
    })
    const rightBed = PlantingNode.parse({
      name: '东侧雨水花园花境',
      outline: [
        [bounds.centerX + 1.3, bounds.maxZ + 1.2],
        [bounds.maxX + 0.4, bounds.maxZ + 1.2],
        [bounds.maxX + 0.4, bounds.maxZ + 3.6],
        [bounds.centerX + 1.3, bounds.maxZ + 3.6],
      ],
      center: [(bounds.centerX + 1.3 + bounds.maxX + 0.4) / 2, bounds.maxZ + 2.4],
      pattern: 'drifts',
      ground: 'mulch',
      edging: 'stone',
      seed: 209,
    })
    state.createNode(leftBed as unknown as AnyNode, site.id as AnyNodeId)
    state.createNode(rightBed as unknown as AnyNode, site.id as AnyNodeId)
    added += 2
  }

  if (existingHedges.length === 0) {
    const hxMin = bounds.minX - 5.8
    const hxMax = bounds.maxX + 5.8
    const hzMin = bounds.minZ - 4.8
    const hzMax = bounds.maxZ + 6.4
    const hedge = HedgeNode.parse({
      name: '庭院边界生态绿篱',
      path: [
        [hxMin, hzMax],
        [hxMin, hzMin],
        [hxMax, hzMin],
        [hxMax, hzMax],
      ],
      closed: false,
      height: 1.25,
      width: 0.72,
      clip: 0.85,
      leafColor: '#487f31',
      seed: 42,
    })
    state.createNode(hedge as unknown as AnyNode, site.id as AnyNodeId)
    added += 1
  }

  if (added === 0) {
    return {
      ok: true,
      addedCount: 0,
      message: '海绵生态草坪、雨水花境与生态绿篱均已铺设完成。',
    }
  }

  return {
    ok: true,
    addedCount: added,
    message: `已添加 ${added} 组庭院绿化构件。`,
  }
}

const retrofitActions = {
  solar: installSolarArray,
  passive: installPassiveRoof,
  trees: plantTrees,
  garden: plantGarden,
}

export type RetrofitKind = keyof typeof retrofitActions

export function retrofitTargets(nodes: Record<string, AnyNode>) {
  const list = Object.values(nodes).filter((node) => node.visible !== false)
  const roof = list.find((node) => node.type === 'roof-segment')
  const needsVent = roof && roof.roofType !== 'flat' && roof.roofType !== 'shed'
  const hasDrainage = list.some((node) => node.type === 'gutter')
  const hasVent = list.some((node) => node.type === 'ridge-vent')
  const trees = list.filter((node) => (node.type as string) === 'trees:tree')
  const hasLawn = list.some((node) => (node.type as string) === 'trees:lawn')
  return {
    solar: list.find((node) => node.type === 'solar-panel'),
    passive: hasDrainage && (!needsVent || hasVent)
      ? list.find((node) => node.type === 'skylight')
      : undefined,
    trees: trees.length >= 5 ? trees[0] : undefined,
    garden: hasLawn ? list.find((node) => (node.type as string) === 'trees:planting') : undefined,
  }
}

export function applyRetrofit(kind: RetrofitKind | 'all'): RetrofitActionResult {
  const { nodes, readOnly } = useScene.getState()
  if (readOnly) return { ok: false, addedCount: 0, message: '当前方案只读。' }
  const { site, groundLevel } = findPrimarySiteAndLevels(nodes)
  if (kind === 'all' && (!site || !groundLevel)) {
    return { ok: false, addedCount: 0, message: '请先创建场地和楼层，或打开示范样板。' }
  }
  return runAsSingleSceneHistoryStep(useScene, () => {
    if (kind !== 'all') return retrofitActions[kind]()
    const installed = retrofitTargets(nodes)
    let addedCount = 0
    for (const key of Object.keys(retrofitActions) as RetrofitKind[]) {
      if (!installed[key]) addedCount += retrofitActions[key]().addedCount
    }
    return {
      ok: true,
      addedCount,
      message: addedCount ? `已添加 ${addedCount} 项构件，可一次撤销。` : '当前方案已配齐改造构件。',
    }
  })
}
