import type { SVGProps } from 'react'
import brandUrl from './assets/iconly/light/Layers - 56649.svg?url'
import boardUrl from './assets/iconly/light/Grid interface - 9242.svg?url'
import listUrl from './assets/iconly/light/Bulleted list - 58964.svg?url'
import reviewUrl from './assets/iconly/light/Show - 38926.svg?url'
import folderUrl from './assets/iconly/light/Folder File - 59223.svg?url'
import addUrl from './assets/iconly/light/Plus 4 - 10960.svg?url'
import menuUrl from './assets/iconly/light/Hamburger menu - 58997.svg?url'
import agentUrl from './assets/iconly/light/Bot - 6316.svg?url'
import settingsUrl from './assets/iconly/light/Setting - 59262.svg?url'
import closeUrl from './assets/iconly/light/Close remove - 802.svg?url'
import filterUrl from './assets/iconly/light/Filter - 59250.svg?url'
import searchUrl from './assets/iconly/light/Search - 12747.svg?url'
import userUrl from './assets/iconly/light/user - 60660.svg?url'
import unassignedUrl from './assets/iconly/light/User circle dash - 60602.svg?url'
import checkUrl from './assets/iconly/light/Checkmark - 801.svg?url'
import clockUrl from './assets/iconly/light/Circle clock - 66121.svg?url'
import todoUrl from './assets/iconly/light/Circle - 13585.svg?url'
import dragUrl from './assets/iconly/light/Drag - 9448.svg?url'
import highUrl from './assets/iconly/light/Arrow Up MD - 67381.svg?url'
import normalUrl from './assets/iconly/light/Minus 4 - 10957.svg?url'
import lowUrl from './assets/iconly/light/Arrow Down MD - 67366.svg?url'
import trashUrl from './assets/iconly/light/Delete - 38884.svg?url'
import copyUrl from './assets/iconly/light/Copy 1 - 25505.svg?url'
import storageUrl from './assets/iconly/light/Database - 5236.svg?url'
import guideUrl from './assets/iconly/light/Book - 56801.svg?url'
import arrowUrl from './assets/iconly/light/Arrow right MD - 53638.svg?url'
import projectUrl from './assets/iconly/light/Folder File - 59225.svg?url'

export { default as projectArt } from './assets/iconly/real/folder-basic.webp?url'

export interface IconlyProps extends SVGProps<SVGSVGElement> {
  size?: number | string
}

// Keep the original drawing and let BoardUI choose the colour for each control state.
function fromIconly(url: string) {
  const mask = `url("${url}") center / contain no-repeat`
  return function IconlyIcon({ size = '1em', width = size, height = size, style, ...props }: IconlyProps) {
    const named = Boolean(props['aria-label'] || props['aria-labelledby'])
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 24 24"
        focusable="false"
        role={named ? 'img' : undefined}
        aria-hidden={named ? undefined : true}
        {...props}
        style={{ mask, WebkitMask: mask, ...style }}
      >
        <rect width="24" height="24" fill="currentColor" />
      </svg>
    )
  }
}

export const BrandIcon = fromIconly(brandUrl)
export const BoardIcon = fromIconly(boardUrl)
export const ListIcon = fromIconly(listUrl)
export const ReviewIcon = fromIconly(reviewUrl)
export const FolderIcon = fromIconly(folderUrl)
export const AddIcon = fromIconly(addUrl)
export const MenuIcon = fromIconly(menuUrl)
export const AgentIcon = fromIconly(agentUrl)
export const SettingsIcon = fromIconly(settingsUrl)
export const CloseIcon = fromIconly(closeUrl)
export const FilterIcon = fromIconly(filterUrl)
export const SearchIcon = fromIconly(searchUrl)
export const UserIcon = fromIconly(userUrl)
export const UnassignedIcon = fromIconly(unassignedUrl)
export const CheckIcon = fromIconly(checkUrl)
export const ClockIcon = fromIconly(clockUrl)
export const TodoIcon = fromIconly(todoUrl)
export const DragIcon = fromIconly(dragUrl)
export const HighIcon = fromIconly(highUrl)
export const NormalIcon = fromIconly(normalUrl)
export const LowIcon = fromIconly(lowUrl)
export const TrashIcon = fromIconly(trashUrl)
export const CopyIcon = fromIconly(copyUrl)
export const StorageIcon = fromIconly(storageUrl)
export const GuideIcon = fromIconly(guideUrl)
export const ArrowIcon = fromIconly(arrowUrl)
export const ProjectIcon = fromIconly(projectUrl)
