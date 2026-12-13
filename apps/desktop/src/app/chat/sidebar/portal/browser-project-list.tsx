import { type ReactNode, useId } from 'react'

import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { agentSidebarKey } from '@/store/agent-sidebar-preferences'

import { agentKey, type SimplifiedAgent } from '../use-simplified-agents'

interface BrowserProjectListProps {
  agents: readonly SimplifiedAgent[]
  connectionId: string | null
  profile: string
  showAll: boolean
  renderAgent: (agent: SimplifiedAgent) => ReactNode
}

interface BrowserNewProjectActionProps {
  agents: readonly SimplifiedAgent[]
  connectionId: string | null
  profile: string
  onNewProject: (agent: SimplifiedAgent) => void
}

/** Project creation precedes chat creation and stays bound to the selected owner. */
export function BrowserNewProjectAction(props: BrowserNewProjectActionProps) {
  const ownerKey = agentSidebarKey({ connectionId: props.connectionId, profile: props.profile })
  const agent = props.agents.find(candidate => agentKey(candidate) === ownerKey)
  return (
    <Button
      className="browser-new-project-action"
      data-slot="browser-new-project-action"
      disabled={!agent}
      onClick={() => agent && props.onNewProject(agent)}
      variant="ghost"
    >
      <Codicon aria-hidden name="new-folder" size="1rem" />
      <span>New project</span>
    </Button>
  )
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
            {props.renderAgent(agent)}
          </div>
        ))}
      </div>
    </section>
  )
}
