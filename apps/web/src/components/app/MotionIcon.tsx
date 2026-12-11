import { useEffect, useEffectEvent, useRef } from 'react'
import type { AnimationItem } from 'lottie-web'
import { cn } from '@/lib/utils'

/** Animated Iconly Pro icons (Lottie, Light style), copied into src/assets/iconly/motion. */
const sources = {
  brand: () => import('@/assets/iconly/motion/layers.json'),
  sparks: () => import('@/assets/iconly/motion/sparks-ai.json'),
  agentWorking: () => import('@/assets/iconly/motion/loading-ai-generate.json'),
  aiSquareSpark: () => import('@/assets/iconly/motion/ai-square-spark.json'),
  sun: () => import('@/assets/iconly/motion/sun.json'),
  moon: () => import('@/assets/iconly/motion/moon.json'),
  refresh: () => import('@/assets/iconly/motion/refresh.json'),
  cloudCheck: () => import('@/assets/iconly/motion/cloud-check.json'),
  cloudError: () => import('@/assets/iconly/motion/cloud-error.json'),
  cloudRefresh: () => import('@/assets/iconly/motion/cloud-refresh.json'),
  loading: () => import('@/assets/iconly/motion/loading-circle.json'),
  celebrate: () => import('@/assets/iconly/motion/celebration-stars.json'),
  question: () => import('@/assets/iconly/motion/message-ai.json'),
  // Toasts (Iconly Pro Motion, Alert, Two-Tone): one per kind, so the kind reads at a glance.
  toastSuccess: () => import('@/assets/iconly/motion/toast-success.json'),
  toastError: () => import('@/assets/iconly/motion/toast-error.json'),
  toastWarning: () => import('@/assets/iconly/motion/toast-warning.json'),
  toastInfo: () => import('@/assets/iconly/motion/toast-info.json'),
} as const

export type MotionIconName = keyof typeof sources

/**
 * - `loop`: plays on repeat, for work that is going on right now.
 * - `once`: plays one time when it appears and again whenever `replay` changes.
 * - `hover`: plays once when its control is hovered or focused with the keyboard.
 * - `still`: shows the first frame.
 * Under reduced motion every mode shows the first frame, and a loop pauses while the icon is off screen.
 */
export type MotionIconMode = 'loop' | 'once' | 'hover' | 'still'

// The light player renders keyframed SVG motion. Loaded once, on first use.
let player: Promise<typeof import('lottie-web/build/player/lottie_light').default> | undefined
const loadPlayer = () => (player ??= import('lottie-web/build/player/lottie_light').then((module) => module.default))
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function MotionIcon({
  name,
  mode = 'still',
  replay,
  className,
}: {
  name: MotionIconName
  mode?: MotionIconMode
  /** With mode `once`, a new value plays the icon again. */
  replay?: unknown
  className?: string
}) {
  const host = useRef<HTMLSpanElement>(null)
  const item = useRef<AnimationItem | null>(null)
  const onScreen = useRef(true)

  const syncLoop = useEffectEvent(() => {
    const animation = item.current
    if (!animation) return
    if (reduced()) animation.goToAndStop(0, true)
    else if (onScreen.current && !document.hidden) animation.play()
    else animation.pause()
  })

  function playOnce() {
    if (!item.current || reduced()) return
    item.current.loop = false
    item.current.goToAndPlay(0, true)
  }
  // Puts the animation in the state `mode` asks for; `fresh` is true right after it loaded.
  const apply = useEffectEvent((fresh: boolean) => {
    const animation = item.current
    if (!animation) return
    if (reduced() || mode === 'still' || mode === 'hover') {
      animation.loop = false
      animation.goToAndStop(0, true)
    } else if (mode === 'loop') {
      animation.loop = true
      syncLoop()
    } else if (fresh) playOnce()
  })
  const restart = useEffectEvent(() => {
    if (mode === 'once') playOnce()
  })

  // Load the player and the icon, then keep the animation for the other effects to drive.
  useEffect(() => {
    let cancelled = false
    void Promise.all([loadPlayer(), sources[name]()]).then(([lottie, data]) => {
      if (cancelled || !host.current) return
      item.current = lottie.loadAnimation({
        container: host.current,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        // Each icon gets its own copy: the player mutates the data it is given.
        animationData: structuredClone(data.default),
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
      })
      item.current.addEventListener('DOMLoaded', () => apply(true))
    })
    return () => {
      cancelled = true
      item.current?.destroy()
      item.current = null
    }
  }, [name])

  useEffect(() => apply(false), [mode])
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => apply(true)
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])
  // A new replay value plays a `once` icon again.
  useEffect(() => restart(), [replay])

  // Hover and keyboard focus share the same feedback on the containing control.
  useEffect(() => {
    if (mode !== 'hover' || !host.current) return
    const target = host.current.closest<HTMLElement>('button, a') ?? host.current
    const play = () => playOnce()
    target.addEventListener('pointerenter', play)
    target.addEventListener('focusin', play)
    return () => {
      target.removeEventListener('pointerenter', play)
      target.removeEventListener('focusin', play)
    }
  }, [mode])

  // A loop off screen or in a hidden tab only costs battery. It pauses there and picks up again once it is back on
  // screen and the tab is shown, whichever happens last.
  useEffect(() => {
    if (mode !== 'loop' || !host.current) return
    onScreen.current = true
    const sync = () => syncLoop()
    const observer = new IntersectionObserver(([entry]) => {
      onScreen.current = entry?.isIntersecting ?? true
      sync()
    })
    observer.observe(host.current)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [mode])

  return (
    <span
      ref={host}
      aria-hidden
      data-motion-icon={name}
      className={cn('motion-icon inline-block shrink-0', className)}
    />
  )
}
