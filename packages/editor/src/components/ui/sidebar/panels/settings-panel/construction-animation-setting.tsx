'use client'

import type { ConstructionRevealLevel } from '@aedifex/viewer'
import {
  chooseConstructionLevel,
  useConstructionRevealLevel,
  useFramingAvailable,
} from '../../../../../store/use-construction-reveal'
import { SegmentedControl } from '../../../controls/segmented-control'
import { Badge } from '../../../primitives/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../primitives/tooltip'

/** Why Framing is greyed out. */
export const FRAMING_NEEDS_ARCHITECT = 'Framing needs the Architect plugin.'

const OPTIONS: { label: string; value: ConstructionRevealLevel; title: string; badge?: string }[] = [
  { label: '关闭', value: 'off', title: 'AI 建造构件立即生成，无过程动画。' },
  {
    label: '简洁',
    value: 'simple',
    title: '墙体与构件平滑生长呈现，无音效与尘雾。',
  },
  {
    label: '完整',
    value: 'full',
    title: '构件依次落位装配，伴随完整施工动效。',
  },
  {
    label: '骨架',
    value: 'framing',
    title: '完整动画并优先展示结构骨架装配。',
    badge: 'Pro',
  },
]

/**
 * The four levels as the control offers them: Framing is greyed out, with the reason as its tip,
 * where the project has no plugin that draws the framing.
 */
export function constructionLevelOptions(framingAvailable: boolean) {
  return OPTIONS.map((option) =>
    option.value === 'framing' && !framingAvailable
      ? { ...option, title: FRAMING_NEEDS_ARCHITECT, disabled: true }
      : { ...option, disabled: false },
  )
}

/** How much of an AI build plays as a construction. */
export function ConstructionAnimationSetting() {
  // What plays: the person's choice, or Framing where the framing plugin is installed and Full where it is not.
  const level = useConstructionRevealLevel()
  const framingAvailable = useFramingAvailable()
  const current = OPTIONS.find((option) => option.value === level)
  const options = constructionLevelOptions(framingAvailable).map((option) => {
    const label = option.badge ? (
      <span className="inline-flex items-center gap-1.5">
        {option.label}
        <Badge label={option.badge} />
      </span>
    ) : (
      option.label
    )
    if (!option.disabled) return { ...option, label }
    return {
      ...option,
      title: undefined,
      label: (
        <Tooltip>
          <TooltipTrigger asChild>
            <span>{label}</span>
          </TooltipTrigger>
          <TooltipContent>{option.title}</TooltipContent>
        </Tooltip>
      ),
    }
  })
  return (
    <div className="space-y-2 py-1">
      <div className="space-y-0.5">
        <p className="font-medium text-sm">建造动画效果</p>
        <p className="text-muted-foreground text-xs">{current?.title}</p>
      </div>
      <SegmentedControl
        aria-label="建造动画效果"
        onChange={(next) => chooseConstructionLevel(next, framingAvailable)}
        options={options}
        value={level}
      />
    </div>
  )
}
