import { readPlatformStats } from '@/components/stats/stats-data'
import { baselineFromLegacyGames } from './baseline'
import {
  getOrCreateDeviceId,
  newUuid,
  readFrozenBaseline,
  writeFrozenBaseline,
} from './store'
import type { FrozenBaseline } from './types'

/**
 * Captures the legacy saves into a permanent snapshot. Called once on first
 * app load after this feature ships; never modified afterwards so post-cutover
 * plays are counted only through the session log.
 */
export function buildFrozenBaseline(now: Date = new Date()): FrozenBaseline {
  const stats = readPlatformStats(now)
  return {
    version: 1,
    baselineId: newUuid(),
    deviceId: getOrCreateDeviceId(),
    capturedAt: now.toISOString(),
    games: baselineFromLegacyGames(stats.games),
  }
}

/**
 * Browser-only bootstrap. Returns the existing snapshot or writes a new one.
 * When storage is unavailable the freshly built snapshot is still returned so
 * the current page can show guest stats.
 */
export function ensureFrozenBaseline(now: Date = new Date()): FrozenBaseline | null {
  const existing = readFrozenBaseline()
  if (existing) return existing
  try {
    const baseline = buildFrozenBaseline(now)
    writeFrozenBaseline(baseline)
    return baseline
  } catch {
    return null
  }
}
