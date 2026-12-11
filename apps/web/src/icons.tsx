import type { SVGProps } from 'react'
import sunUrl from './assets/iconly/light/Sun - 60058.svg?url'
import moonUrl from './assets/iconly/light/Moon - 59997.svg?url'
import errorUrl from './assets/iconly/light/Danger Circle - 38186.svg?url'
import sortUrl from './assets/iconly/light/Swap vertical - 54150.svg?url'
import boardUrl from './assets/iconly/light/Grid interface - 9242.svg?url'
import listUrl from './assets/iconly/light/Bulleted list - 58964.svg?url'
import reviewUrl from './assets/iconly/light/Show - 38926.svg?url'
import folderUrl from './assets/iconly/light/Folder File - 59223.svg?url'
import addUrl from './assets/iconly/light/Plus 4 - 10960.svg?url'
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
import lowUrl from './assets/iconly/light/Arrow Down MD - 67366.svg?url'
import trashUrl from './assets/iconly/light/Delete - 38884.svg?url'
import copyUrl from './assets/iconly/light/Copy 1 - 25505.svg?url'
import guideUrl from './assets/iconly/light/Book - 56801.svg?url'
import docsUrl from './assets/iconly/light/Document 3 lines - 25503.svg?url'
import downloadUrl from './assets/iconly/light/Download - 38888.svg?url'
import systemUrl from './assets/iconly/light/Activity - 38147.svg?url'
import storageUrl from './assets/iconly/light/Database - 5236.svg?url'
import uploadUrl from './assets/iconly/light/Upload - 38935.svg?url'

export interface IconlyProps extends SVGProps<SVGSVGElement> {
  size?: number | string
}

// Keep the original drawing and inherit the colour for each control state.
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

export const ErrorIcon = fromIconly(errorUrl)
export const SunIcon = fromIconly(sunUrl)
export const MoonIcon = fromIconly(moonUrl)
export const SortIcon = fromIconly(sortUrl)
export const BoardIcon = fromIconly(boardUrl)
export const ListIcon = fromIconly(listUrl)
export const ReviewIcon = fromIconly(reviewUrl)
export const FolderIcon = fromIconly(folderUrl)
export const AddIcon = fromIconly(addUrl)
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
export const LowIcon = fromIconly(lowUrl)
export const TrashIcon = fromIconly(trashUrl)
export const CopyIcon = fromIconly(copyUrl)
export const GuideIcon = fromIconly(guideUrl)
export const DocsIcon = fromIconly(docsUrl)
export const DownloadIcon = fromIconly(downloadUrl)
export const SystemIcon = fromIconly(systemUrl)
export const StorageIcon = fromIconly(storageUrl)
export const UploadIcon = fromIconly(uploadUrl)
