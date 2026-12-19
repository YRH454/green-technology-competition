'use client'

import { ANIMATION_SPEEDS, type AnimationSpeed, normalizeAnimationSpeed } from '@aedifex/viewer'
import useConstructionReveal from '../../../../../store/use-construction-reveal'
import { SegmentedControl } from '../../../controls/segmented-control'

const label = (speed: AnimationSpeed) => `×${speed}`

// The control's values are strings; a step is its number as text.
const OPTIONS = ANIMATION_SPEEDS.map((speed) => ({
  label: label(speed),
  value: String(speed),
  title: speed === 1 ? 'The pace builds were made at.' : `Builds play ×${speed} as fast.`,
}))

/** How fast what the AI builds plays: ×0.5 to ×2, for the Full and Framing animations and their undo. */
export function AnimationSpeedSetting() {
  const level = useConstructionReveal((state) => state.level)
  const speed = useConstructionReveal((state) => state.speed)
  const setSpeed = useConstructionReveal((state) => state.setSpeed)
  const off = level === 'off'
  return (
    <div className="space-y-2 py-1">
      <div className="space-y-0.5">
        <p className="font-medium text-sm">动画播放速度</p>
        <p className="text-muted-foreground text-xs">
          {off
            ? '开启建造动画后可调整播放倍速。'
            : '倍速越高建造过程越快，下次生成生效。'}
        </p>
      </div>
      <SegmentedControl
        aria-label="动画播放速度"
        onChange={(value) => setSpeed(normalizeAnimationSpeed(Number(value)))}
        options={OPTIONS}
        value={String(speed)}
      />
    </div>
  )
}
