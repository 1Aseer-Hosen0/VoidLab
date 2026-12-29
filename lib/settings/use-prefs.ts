'use client'

import { useSyncExternalStore } from 'react'
import {
  getLocalSettings,
  getPrefs,
  getServerLocalSettings,
  getServerPrefs,
  LOCAL_SETTINGS_CHANGE_EVENT,
  subscribePrefs,
  type LocalSettings,
  type Prefs,
} from './prefs'

/** Subscribes a component to `voidlab:prefs` (this tab and other tabs). */
export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribePrefs, getPrefs, getServerPrefs)
}

function subscribeLocalSettings(listener: () => void): () => void {
  const onStorage = () => listener()
  window.addEventListener(LOCAL_SETTINGS_CHANGE_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(LOCAL_SETTINGS_CHANGE_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** Subscribes to gameplay prefs, community name, and the saved-bytes counter. */
export function useLocalSettings(): LocalSettings {
  return useSyncExternalStore(subscribeLocalSettings, getLocalSettings, getServerLocalSettings)
}
