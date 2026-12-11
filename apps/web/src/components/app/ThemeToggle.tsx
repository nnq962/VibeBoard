import { useTheme } from 'next-themes'
import { ThemeTogglerButton, ThemeTogglerButtonIcon } from '@/components/animate-ui/buttons/theme-toggler'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { MotionIcon } from './MotionIcon'

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const selection = theme === 'light' || theme === 'dark' ? theme : 'system'
  const resolved = resolvedTheme === 'dark' ? 'dark' : 'light'
  const dark = resolved === 'dark'
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <ThemeTogglerButton
            type="button"
            variant="ghost"
            size="sm"
            className="text-muted-foreground pointer-coarse:size-11"
            theme={selection}
            resolvedTheme={resolved}
            setTheme={setTheme}
            modes={['light', 'dark']}
            aria-label="Giao diện tối"
            aria-pressed={dark}
          />
        }
      >
        <ThemeTogglerButtonIcon
          light={<MotionIcon name="sun" mode="loop" className="size-5" />}
          dark={<MotionIcon name="moon" mode="loop" className="size-5" />}
        />
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end">
        {dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
      </TooltipContent>
    </Tooltip>
  )
}
