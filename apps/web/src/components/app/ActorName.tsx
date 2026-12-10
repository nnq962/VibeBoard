import { AgentIcon, UserIcon } from '@/icons'

const actorNames: Record<string, string> = { me: 'Tôi', agent: 'Agent', vibeboard: 'VibeBoard' }

/** Who made a change: the owner (`me`) or an Agent by the name it sent in X-Actor. */
export function ActorName({ actor }: { actor: string }) {
  const Icon = actor === 'me' ? UserIcon : AgentIcon
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
      <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{actorNames[actor] ?? actor}</span>
    </span>
  )
}

/** Actors that are not Agents: the owner and the demo seed. */
export function isAgent(actor: string) {
  return actor !== 'me' && actor !== 'vibeboard'
}
