import { type ReactNode, useId } from 'react'

import { Button } from '@/components/ui/button'
import { agentSidebarKey } from '@/store/agent-sidebar-preferences'

import { agentKey, type SimplifiedAgent } from '../use-simplified-agents'

interface BrowserProjectListProps {
  agents: readonly SimplifiedAgent[]
  connectionId: string | null
  profile: string
  showAll: boolean
  onNewProject?: (agent: SimplifiedAgent) => void
  renderAgent: (agent: SimplifiedAgent) => ReactNode
}

/** Keep the loose-chat boundary inside its owner tree, including unsent drafts. */
export function BrowserUnassignedChats({ children }: { children: ReactNode }) {
  const headingId = useId()

  return (
    <>
      <hr className="my-2 border-0 border-t border-(--portal-stroke-edge)" />
      <section aria-labelledby={headingId} className="browser-unassigned-chats">
        <h3 className="portal-section-header" id={headingId}>
          Chats tanpa project
        </h3>
        {children}
      </section>
    </>
  )
}

/** Projects reuse the sidebar's owner-qualified membership, paging and chat actions. */
export function BrowserProjectList(props: BrowserProjectListProps) {
  const ownerKey = agentSidebarKey({ connectionId: props.connectionId, profile: props.profile })
  const visible = props.showAll ? props.agents : props.agents.filter(agent => agentKey(agent) === ownerKey)
  return (
    <section className="browser-project-list portal-section" data-slot="agent-section">
      <div className="portal-section-scroll">
        {visible.map(agent => (
          <div key={agentKey(agent)}>
            {props.showAll && <h3 className="portal-section-header">{agent.label}</h3>}
            {props.onNewProject && (
              <Button onClick={() => props.onNewProject?.(agent)} size="sm" variant="ghost">
                New project
              </Button>
            )}
            {props.renderAgent(agent)}
          </div>
        ))}
      </div>
    </section>
  )
}
