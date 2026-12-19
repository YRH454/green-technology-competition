import { Keyboard } from 'lucide-react'
import { Button } from './../../../../../components/ui/primitives/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './../../../../../components/ui/primitives/dialog'
import {
  ShortcutToken,
  shortcutDisplayValue,
} from './../../../../../components/ui/primitives/shortcut-token'

type Shortcut = {
  keys: string[]
  action: string
  note?: string
}

type ShortcutCategory = {
  title: string
  shortcuts: Shortcut[]
}

const SHORTCUT_CATEGORIES: ShortcutCategory[] = [
  {
    title: '视图导航',
    shortcuts: [
      { keys: ['1'], action: '切换到场地视图' },
      { keys: ['2'], action: '切换到建筑视图' },
      { keys: ['\\'], action: '开启或关闭 3D / 2D 双视图分屏' },
      { keys: ['F'], action: '打开物品家具目录' },
      { keys: ['Z'], action: '绘制房间区域' },
      { keys: ['Cmd/Ctrl', '↑'], action: '切换到上一楼层' },
      { keys: ['Cmd/Ctrl', '↓'], action: '切换到下一楼层' },
      { keys: ['Cmd/Ctrl', 'B'], action: '展开或收起左侧栏' },
    ],
  },
  {
    title: '模式与撤销',
    shortcuts: [
      { keys: ['V'], action: '选择模式' },
      { keys: ['B'], action: '建造模式' },
      { keys: ['M'], action: '尺寸测距工具' },
      { keys: ['X'], action: '删除模式' },
      { keys: ['Esc'], action: '取消当前工具并返回选择模式' },
      { keys: ['Delete / Backspace'], action: '删除选中构件' },
      { keys: ['Cmd/Ctrl', 'Z'], action: '撤销上一步' },
      { keys: ['Cmd/Ctrl', 'Shift', 'Z'], action: '重做' },
      { keys: ['Cmd/Ctrl', 'S'], action: '立即保存' },
    ],
  },
  {
    title: '复制与粘贴',
    shortcuts: [
      { keys: ['Cmd/Ctrl', 'C'], action: '复制选中构件' },
      { keys: ['Cmd/Ctrl', 'X'], action: '剪切选中构件' },
      {
        keys: ['Cmd/Ctrl', 'V'],
        action: '粘贴并放置构件',
        note: '跟随鼠标预览，点击即可放置，按 Esc 取消。',
      },
      { keys: ['Cmd/Ctrl', '左键'], action: '多选或取消多选构件' },
      { keys: ['R', 'T'], action: '绕中心旋转 ±45°' },
      { keys: ['Cmd/Ctrl', 'G'], action: '临时编组选中构件' },
      { keys: ['Esc'], action: '清空当前选择' },
    ],
  },
  {
    title: '构件放置与相机视角',
    shortcuts: [
      { keys: ['E'], action: '开关门窗或柜门交互预览' },
      { keys: ['Shift'], action: '拖动或绘制时临时解除网格对齐与角度约束' },
      { keys: ['W', 'A', 'S', 'D'], action: '平移相机（漫游模式下为前后左右行走）' },
      { keys: ['鼠标中键 / 空格+左键'], action: '平移 3D 视图' },
      { keys: ['鼠标右键拖动'], action: '环绕旋转 3D 视角' },
    ],
  },
]

function ShortcutKeys({ keys }: { keys: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {keys.map((key, index) => (
        <div className="flex items-center gap-1" key={`${key}-${index}`}>
          {index > 0 ? <span className="text-[10px] text-muted-foreground">+</span> : null}
          <ShortcutToken displayValue={shortcutDisplayValue(key)} value={key} />
        </div>
      ))}
    </div>
  )
}

export function KeyboardShortcutsDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="w-full justify-start gap-2" variant="outline">
          <Keyboard className="size-4" />
          快捷键说明
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>快捷键说明</DialogTitle>
          <DialogDescription>
            快捷键会随当前编辑模式自动切换；绘图过程中按住 Shift 可临时关闭对齐约束。
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {SHORTCUT_CATEGORIES.map((category) => (
            <section className="space-y-2" key={category.title}>
              <h3 className="font-medium text-sm">{category.title}</h3>
              <div className="overflow-hidden rounded-md border border-border/80">
                {category.shortcuts.map((shortcut, index) => (
                  <div
                    className="grid grid-cols-[minmax(130px,220px)_1fr] gap-3 px-3 py-2"
                    key={`${category.title}-${shortcut.action}`}
                  >
                    <ShortcutKeys keys={shortcut.keys} />
                    <div>
                      <p className="text-sm">{shortcut.action}</p>
                      {shortcut.note ? (
                        <p className="text-muted-foreground text-xs">{shortcut.note}</p>
                      ) : null}
                    </div>
                    {index < category.shortcuts.length - 1 ? (
                      <div className="col-span-2 border-border/60 border-b" />
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
