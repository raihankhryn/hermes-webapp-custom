import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { agentKey, type SimplifiedAgent } from '../use-simplified-agents'

import { BrowserProjectList } from './browser-project-list'
import * as browserProjects from './browser-project-list'

const agents: SimplifiedAgent[] = [
  { id: 'one', profile: 'work', label: 'Work', connectionId: 'local', gateway: 'Local' },
  { id: 'two', profile: 'work', label: 'Other machine', connectionId: 'remote', gateway: 'Remote' },
  { id: 'three', profile: 'alias', targetProfile: 'default', label: 'Alias', connectionId: null, gateway: 'Local' }
]
afterEach(cleanup)

it('renders only the selected owner project/session tree without agent columns', () => {
  const { rerender } = render(
    <BrowserProjectList
      agents={agents}
      connectionId={null}
      profile="work"
      renderAgent={agent => <button>{agent.label} projects</button>}
      showAll={false}
    />
  )
  expect(screen.getByRole('button', { name: 'Work projects' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Other machine projects' })).toBeNull()
  rerender(
    <BrowserProjectList
      agents={agents}
      connectionId="local"
      profile="default"
      renderAgent={agent => <button>{agent.label} projects</button>}
      showAll={false}
    />
  )
  expect(screen.getByRole('button', { name: 'Alias projects' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Work projects' })).toBeNull()
})

it('retains every owner tree in explicit all profiles mode', () => {
  render(
    <BrowserProjectList
      agents={agents}
      connectionId="local"
      profile="work"
      renderAgent={agent => <button>{agentKey(agent)}</button>}
      showAll
    />
  )
  expect(screen.getAllByRole('button')).toHaveLength(3)
})
it('starts top-level project creation only for the selected owner', () => {
  expect(browserProjects).toHaveProperty('BrowserNewProjectAction', expect.any(Function))
  const { BrowserNewProjectAction } = browserProjects
  const create = vi.fn()
  const { rerender } = render(
    <BrowserNewProjectAction agents={agents} connectionId="local" onNewProject={create} profile="work" />
  )
  fireEvent.click(screen.getByRole('button', { name: 'New project' }))
  expect(create).toHaveBeenLastCalledWith(agents[0])
  rerender(<BrowserNewProjectAction agents={agents} connectionId="remote" onNewProject={create} profile="work" />)
  fireEvent.click(screen.getByRole('button', { name: 'New project' }))
  expect(create).toHaveBeenLastCalledWith(agents[1])
  rerender(<BrowserNewProjectAction agents={agents} connectionId="local" onNewProject={create} profile="default" />)
  fireEvent.click(screen.getByRole('button', { name: 'New project' }))
  expect(create).toHaveBeenLastCalledWith(agents[2])
  rerender(<BrowserNewProjectAction agents={[]} connectionId="local" onNewProject={create} profile="work" />)
  expect(screen.getByRole('button', { name: 'New project' }).hasAttribute('disabled')).toBe(true)
  expect(create).toHaveBeenCalledTimes(3)
})

it('separates unassigned chats and drafts inside each owner tree', () => {
  expect(browserProjects).toHaveProperty('BrowserUnassignedChats', expect.any(Function))
  const { BrowserUnassignedChats } = browserProjects
  render(
    <BrowserProjectList
      agents={agents}
      connectionId="local"
      profile="work"
      renderAgent={agent => (
        <section aria-label={agent.label}>
          <details open>
            <summary>{agent.label} project</summary>
            <div className="portal-project-chats">
              <button>{agent.label} assigned</button>
            </div>
          </details>
          <BrowserUnassignedChats>
            <button>{agent.label} draft</button>
            <button>{agent.label} unassigned</button>
          </BrowserUnassignedChats>
        </section>
      )}
      showAll
    />
  )
  for (const agent of agents) {
    const tree = within(screen.getByRole('region', { name: agent.label }))
    const separator = tree.getByRole('separator')
    expect(separator.tagName).toBe('HR')
    const unassigned = tree.getByRole('region', { name: 'Chats tanpa project' })
    expect(within(unassigned).getByRole('button', { name: `${agent.label} draft` })).toBeTruthy()
    expect(within(unassigned).getByRole('button', { name: `${agent.label} unassigned` })).toBeTruthy()
    expect(within(unassigned).queryByRole('button', { name: `${agent.label} assigned` })).toBeNull()
    expect(separator.compareDocumentPosition(unassigned) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }
})
