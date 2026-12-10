import { AgentIcon } from '@/icons'
import { cn } from '@/lib/utils'

const logos = import.meta.glob<string>('../../assets/agents/*.svg', {
  eager: true,
  query: '?no-inline',
  import: 'default',
})

const tones = {
  orange: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
  sky: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  violet: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200',
  teal: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
  neutral: 'bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100',
} as const

/** Match MCP actor names, including CLI and vendor aliases. Custom names keep a consistent fallback color. */
const brands = [
  {
    logo: 'claudecode-color',
    tone: 'orange',
    aliases: ['claude', 'claudecode', 'claudecli', 'anthropicclaude', 'claudedesktop'],
  },
  { logo: 'codex-color', tone: 'sky', aliases: ['codex', 'codexcli', 'codexdesktop', 'openaicodex'] },
  { logo: 'cursor', tone: 'neutral', aliases: ['cursor', 'cursoragent', 'cursorcli'] },
  { logo: 'githubcopilot', tone: 'violet', aliases: ['githubcopilot', 'copilot', 'copilotcli', 'githubcopilotcli'] },
  { logo: 'copilot-color', tone: 'sky', aliases: ['microsoftcopilot'] },
  { logo: 'gemini-color', tone: 'sky', aliases: ['gemini', 'googlegemini'] },
  { logo: 'geminicli-color', tone: 'sky', aliases: ['geminicli', 'googlegeminicli'] },
  { logo: 'windsurf', tone: 'teal', aliases: ['windsurf', 'windsurfcascade', 'cascade'] },
  { logo: 'cline', tone: 'neutral', aliases: ['cline', 'clinecli'] },
  { logo: 'roocode', tone: 'neutral', aliases: ['roo', 'roocode', 'roocline'] },
  { logo: 'opencode', tone: 'neutral', aliases: ['opencode', 'opencodecli'] },
  { logo: 'kiro-color', tone: 'violet', aliases: ['kiro', 'kirocli'] },
  { logo: 'amp-color', tone: 'orange', aliases: ['amp', 'ampcli', 'sourcegraphamp'] },
  { logo: 'openhands-color', tone: 'orange', aliases: ['openhands', 'openhandscli'] },
  { logo: 'antigravity-color', tone: 'sky', aliases: ['antigravity', 'googleantigravity'] },
  { logo: 'devin-color', tone: 'sky', aliases: ['devin', 'devinai'] },
  { logo: 'trae-color', tone: 'teal', aliases: ['trae', 'traeide'] },
] as const
const fallbackTones = Object.values(tones)
const byActor = new Map<string, (typeof brands)[number]>(
  brands.flatMap((brand) => brand.aliases.map((alias) => [alias, brand] as const)),
)

function fallbackTone(actor: string) {
  let hash = 0
  for (const char of actor) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return fallbackTones[hash % fallbackTones.length]
}

/** Logos are bundled with the board and the actor's adjacent label supplies the accessible name. */
export function AgentAvatar({ actor, className }: { actor: string; className?: string }) {
  const key = actor
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '')
  const brand = byActor.get(key)
  return (
    <span
      aria-hidden
      data-agent-avatar={actor}
      className={cn(
        'inline-grid size-5 shrink-0 place-items-center rounded-full select-none',
        brand ? tones[brand.tone] : fallbackTone(key),
        className,
      )}
    >
      {brand ? (
        <img
          alt=""
          draggable={false}
          data-agent-logo={brand.logo}
          src={logos['../../assets/agents/' + brand.logo + '.svg']}
          className={cn('size-3/4 object-contain', !brand.logo.endsWith('-color') && 'dark:invert')}
        />
      ) : (
        <AgentIcon className="size-3/4" />
      )}
    </span>
  )
}
