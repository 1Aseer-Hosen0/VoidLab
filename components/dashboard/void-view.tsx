'use client'

import { useAuth } from '@/components/auth/auth-provider'
import { PlatformShell } from '@/components/layout/platform-shell'
import { useDailyStatus } from '@/components/day-up/use-daily-status'
import { usePlatformStats } from '@/components/stats/use-platform-stats'
import { games } from '@/games/registry/game-registry'
import { GuestHome } from './guest-home'
import { MemberHome } from './member-home'

export function VoidView() {
  const { configured, loading, user } = useAuth()
  const dailyData = useDailyStatus()
  const { stats, account, runtime } = usePlatformStats()

  return (
    <PlatformShell active="void">
      {({ message, announce, openGame }) => {
        const handleQuickStart = (min: number, max: number) => {
          const msg = openGame(games.filter((g) => g.mins >= min && g.mins <= max))
          if (msg) announce(msg)
        }

        if (loading) {
          return (
            <div className="hm" aria-busy="true" aria-label="Loading VoidLab home">
              <div className="hm-skel">
                <div className="hm-skel-bar" style={{ height: 52, maxWidth: 420 }} />
                <div className="hm-skel-bar" style={{ height: 22, maxWidth: 360 }} />
                <div className="hm-kpis" style={{ marginTop: 12 }}>
                  <div className="hm-skel-bar" style={{ height: 96 }} />
                  <div className="hm-skel-bar" style={{ height: 96 }} />
                  <div className="hm-skel-bar" style={{ height: 96 }} />
                  <div className="hm-skel-bar" style={{ height: 96 }} />
                </div>
              </div>
            </div>
          )
        }

        if (user) {
          return (
            <MemberHome
              username={user.username}
              message={message}
              statuses={dailyData?.statuses ?? null}
              stats={stats}
              account={account}
              runtime={runtime}
            />
          )
        }

        return (
          <GuestHome
            configured={configured}
            message={message}
            statuses={dailyData?.statuses ?? null}
            activeRuns={stats?.activeRuns ?? []}
            onQuickStart={handleQuickStart}
          />
        )
      }}
    </PlatformShell>
  )
}
