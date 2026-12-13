// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type * as PortalProjectsSync from '@/store/portal-projects-sync'

const createPortalProjectSynced = vi.fn()
const deletePortalProjectSynced = vi.fn()

vi.mock('@/store/portal-projects-sync', async importOriginal => ({
  ...(await importOriginal<typeof PortalProjectsSync>()),
  createPortalProjectSynced: (...args: unknown[]) => createPortalProjectSynced(...args),
  deletePortalProjectSynced: (...args: unknown[]) => deletePortalProjectSynced(...args)
}))
vi.mock('@/store/notifications', () => ({ notify: vi.fn(), notifyError: vi.fn() }))

import type { SessionInfo } from '@/hermes'
import { notify, notifyError } from '@/store/notifications'
import {
  $portalAgentProjects,
  closePortalCreateProjectDialog,
  openPortalCreateProjectDialog,
  type PortalCreateProjectRequest,
  recordPortalBackendProjectSupport
} from '@/store/portal-projects'
import { $sessions } from '@/store/session'

import { PortalCreateProjectDialog } from './portal-create-project-dialog'

const owner = { connectionId: null, profile: 'default' }
const project = { backend: true, id: 'p_new', name: 'New' }

beforeEach(() => {
  window.localStorage.clear()
  $portalAgentProjects.set({})
  $sessions.set([])
  recordPortalBackendProjectSupport(owner, true)
  createPortalProjectSynced.mockReset()
  deletePortalProjectSynced.mockReset()
  vi.mocked(notify).mockClear()
  vi.mocked(notifyError).mockClear()
})

afterEach(() => {
  delete globalThis.document.documentElement.dataset.hermesDesktopHost
  closePortalCreateProjectDialog()
  cleanup()
})

async function createAndUndo(request: Partial<PortalCreateProjectRequest> = {}): Promise<void> {
  render(<PortalCreateProjectDialog />)
  openPortalCreateProjectDialog({ agentLabel: 'default', owner, session: { id: 's-1', title: 'Chat' }, ...request })
  fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'New' } })
  fireEvent.submit(screen.getByRole('textbox').closest('form')!)
  await waitFor(() => expect(notify).toHaveBeenCalled())
  const toast = vi.mocked(notify).mock.calls.at(-1)?.[0] as { action: { onClick: () => void } }
  toast.action.onClick()
}

it('browser creation asks only for a name and requests a managed workspace', async () => {
  globalThis.document.documentElement.dataset.hermesDesktopHost = 'browser'
  createPortalProjectSynced.mockResolvedValue({ project })
  render(<PortalCreateProjectDialog />)
  openPortalCreateProjectDialog({ agentLabel: 'default', owner })
  const input = await screen.findByRole('textbox')
  expect(globalThis.document.querySelector('[data-slot="portal-create-project-folder"]')).toBeNull()
  fireEvent.change(input, { target: { value: '  New  ' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(createPortalProjectSynced).toHaveBeenCalledWith(
    owner, 'New', { managedWorkspace: true, moveSessionId: undefined }
  ))
})

it('keeps the browser dialog retryable and reports unexpected creation failures', async () => {
  globalThis.document.documentElement.dataset.hermesDesktopHost = 'browser'
  createPortalProjectSynced.mockRejectedValueOnce(new Error('Transport failed'))
  render(<PortalCreateProjectDialog />)
  openPortalCreateProjectDialog({ agentLabel: 'default', owner })
  const input = await screen.findByRole('textbox')
  fireEvent.change(input, { target: { value: 'New' } })
  fireEvent.submit(input.closest('form')!)
  await waitFor(() => expect(notifyError).toHaveBeenCalledWith(expect.any(Error), 'Could not create project'))
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('New')
  expect((screen.getByRole('button', { name: 'Create project' }) as HTMLButtonElement).disabled).toBe(false)
  expect(notify).not.toHaveBeenCalled()
})

it.each(['success', 'failure'])('a late creation %s cannot close or toast over a replacement request', async outcome => {
  let resolve!: (value: unknown) => void
  let reject!: (error: Error) => void
  createPortalProjectSynced.mockImplementationOnce(() => new Promise((done, fail) => { resolve = done; reject = fail }))
  render(<PortalCreateProjectDialog />)
  openPortalCreateProjectDialog({ agentLabel: 'default', owner })
  const input = await screen.findByRole('textbox')
  fireEvent.change(input, { target: { value: 'Old' } })
  fireEvent.submit(input.closest('form')!)
  openPortalCreateProjectDialog({ agentLabel: 'other', owner: { connectionId: null, profile: 'other' } })
  await waitFor(() => expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(''))
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Replacement' } })
  await act(async () => {
    if (outcome === 'success') {
      resolve({ project })
    } else {
      reject(new Error('Late failure'))
    }
  })
  expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('Replacement')
  expect(notify).not.toHaveBeenCalled()
  expect(notifyError).not.toHaveBeenCalled()
})

it('native creation retains the folder picker', async () => {
  render(<PortalCreateProjectDialog />)
  openPortalCreateProjectDialog({ agentLabel: 'default', owner })
  await screen.findByRole('textbox')
  expect(globalThis.document.querySelector('[data-slot="portal-create-project-folder"]')).not.toBeNull()
})

// The dialog never moved the chat when the assignment was refused (another device may have filed it
// since): Undo must not write the chat's old membership over that.
it('Undo only deletes the new project when the chat was not moved into it', async () => {
  createPortalProjectSynced.mockResolvedValue({ moveRefused: true, previousProjectId: undefined, project })

  await createAndUndo()

  expect(deletePortalProjectSynced).toHaveBeenCalledWith(owner, project, undefined)
})

it('Undo returns the chat when it was moved into the new project', async () => {
  createPortalProjectSynced.mockResolvedValue({ previousProjectId: undefined, project })

  await createAndUndo()

  expect(deletePortalProjectSynced).toHaveBeenCalledWith(owner, project, expect.objectContaining({ sessionId: 's-1' }))
})

// The chat header and tab menus have no owner route; their dialog must still find the chat's own
// (connection-tagged) row, or Undo would reset its membership instead of restoring it.
it('Undo restores the stored filing of a chat opened from a menu without an owner route', async () => {
  $sessions.set([
    { connection_id: 'remote-b', id: 's-1', profile: 'default', project_id: 'p_old', started_at: 1 } as SessionInfo
  ])
  createPortalProjectSynced.mockResolvedValue({ previousProjectId: undefined, project })

  await createAndUndo({ unrouted: true })

  expect(deletePortalProjectSynced).toHaveBeenCalledWith(
    owner,
    project,
    expect.objectContaining({ previousStoredProjectId: 'p_old', sessionId: 's-1' })
  )
})
