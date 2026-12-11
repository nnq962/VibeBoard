import { AgentIcon, UserIcon } from '@/icons'
import { AgentAvatar, type MascotState } from './AgentAvatar'

const actorNames: Record<string, string> = { me: 'Tôi', agent: 'Agent', vibeboard: 'VibeBoard' }

/** Who made a change: the owner (`me`) or an Agent by the name it sent in X-Actor. */
export function ActorName({ actor, mascot }: { actor: string; mascot?: MascotState }) {
  // A named Agent gets its own colored initial; the owner, the seed and the generic "agent" keep an icon.
  const named = isAgent(actor) && actor !== 'agent'
  const Icon = actor === 'me' ? UserIcon : AgentIcon
  return (
    // The icon centers on its own, so the name's baseline is the text's and lines up with text next to it.
    <span className="inline-flex min-w-0 items-baseline gap-1.5 font-medium">
      {named ? (
        <AgentAvatar actor={actor} mascot={mascot} className="size-4 self-center text-[9px]" />
      ) : (
        <Icon aria-hidden className="size-3.5 shrink-0 self-center text-muted-foreground" />
      )}
      <span className="truncate">{actorNames[actor] ?? actor}</span>
    </span>
  )
}

/** Actors that are not Agents: the owner and the demo seed. */
export function isAgent(actor: string) {
  return actor !== 'me' && actor !== 'vibeboard'
}
