import clawdWorking from '@/assets/agents/mascots/clawd-working.webp'
import codexWorking from '@/assets/agents/mascots/codex-working.webp'
import codexIdle from '@/assets/agents/mascots/codex-idle.webp'
import { AgentIcon } from '@/icons'
import { cn } from '@/lib/utils'

const logos = import.meta.glob<string>('../../assets/agents/*.svg', {
  eager: true,
  query: '?no-inline',
  import: 'default',
})

const movingImages: Partial<Record<string, string>> = { 'claudecode-color': clawdWorking, 'codex-color': codexWorking }

const fallbackTones = [
  'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
  'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
  'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100',
] as const

/** Match MCP actor names, including CLI and vendor aliases. Custom names keep a consistent fallback color. */
const brands = [
  {
    logo: 'claudecode-color',
    aliases: ['claude', 'claudecode', 'claudecli', 'anthropicclaude', 'claudedesktop'],
  },
  { logo: 'codex-color', aliases: ['codex', 'codexcli', 'codexdesktop', 'openaicodex'] },
  { logo: 'cursor', aliases: ['cursor', 'cursoragent', 'cursorcli'] },
  { logo: 'githubcopilot', aliases: ['githubcopilot', 'copilot', 'copilotcli', 'githubcopilotcli'] },
  { logo: 'copilot-color', aliases: ['microsoftcopilot'] },
  { logo: 'gemini-color', aliases: ['gemini', 'googlegemini'] },
  { logo: 'geminicli-color', aliases: ['geminicli', 'googlegeminicli'] },
  { logo: 'windsurf', aliases: ['windsurf', 'windsurfcascade', 'cascade'] },
  { logo: 'cline', aliases: ['cline', 'clinecli'] },
  { logo: 'roocode', aliases: ['roo', 'roocode', 'roocline'] },
  { logo: 'opencode', aliases: ['opencode', 'opencodecli'] },
  { logo: 'kiro-color', aliases: ['kiro', 'kirocli'] },
  { logo: 'amp-color', aliases: ['amp', 'ampcli', 'sourcegraphamp'] },
  { logo: 'openhands-color', aliases: ['openhands', 'openhandscli'] },
  { logo: 'antigravity-color', aliases: ['antigravity', 'googleantigravity'] },
  { logo: 'devin-color', aliases: ['devin', 'devinai'] },
  { logo: 'trae-color', aliases: ['trae', 'traeide'] },
] as const
const byActor = new Map<string, (typeof brands)[number]>(
  brands.flatMap((brand) => brand.aliases.map((alias) => [alias, brand] as const)),
)

function fallbackTone(actor: string) {
  let hash = 0
  for (const char of actor) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return fallbackTones[hash % fallbackTones.length]
}

/** Logos are bundled with the board and the actor's adjacent label supplies the accessible name. */
export type MascotState = 'working' | 'idle'
export function AgentAvatar({ actor, className, mascot }: { actor: string; className?: string; mascot?: MascotState }) {
  const key = actor
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
  const brand = byActor.get(key)
  const workingImage = brand && mascot === 'working' ? movingImages[brand.logo] : undefined
  return (
    <span
      aria-hidden
      data-agent-avatar={actor}
      className={cn(
        'inline-grid size-5 shrink-0 place-items-center select-none',
        !brand && cn('rounded-full', fallbackTone(key)),
        className,
      )}
    >
      {brand ? (
        <picture className="block size-full">
          {workingImage && <source media="(prefers-reduced-motion: no-preference)" srcSet={workingImage} />}
          <img
            alt=""
            draggable={false}
            data-agent-logo={brand.logo}
            src={
              mascot && brand.logo === 'codex-color' ? codexIdle : logos['../../assets/agents/' + brand.logo + '.svg']
            }
            className={cn(
              'size-full object-contain',
              !brand.logo.endsWith('-color') && 'dark:invert',
              mascot === 'working' && brand.logo === 'githubcopilot' && 'copilot-working',
            )}
          />
        </picture>
      ) : (
        <AgentIcon className="size-3/4" />
      )}
    </span>
  )
}
