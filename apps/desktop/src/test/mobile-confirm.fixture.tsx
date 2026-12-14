import '@/styles.css'
import '@/app/redesign/tokens/index.css'
import '@/app/redesign/portal-shell.css'
import '@/app/redesign/portal-floating.css'
import '@/app/redesign/portal-controls.css'
import '@/app/redesign/portal-typography.css'

import { useState } from 'react'
import { createRoot } from 'react-dom/client'

import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RootTooltipProvider } from '@/components/ui/tooltip'

// Disposable real-component fixture. No session, gateway, provider or production record.
const params = new URLSearchParams(location.search)
const root = document.documentElement
root.className = params.get('theme') ?? 'dark'
root.dataset.hermesDesktopHost = params.get('host') ?? 'browser'
const name = params.has('long') ? 'Synthetic ' + 'long session title '.repeat(22) : 'Synthetic chat'
const project = params.get('kind') === 'project'

function Fixture() {
  const [open, setOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [calls, setCalls] = useState(0)
  return (
    <RootTooltipProvider>
      <button onClick={() => setOpen(true)} type="button">
        Open delete
      </button>
      <button onClick={() => setFormOpen(true)} type="button">
        Open form
      </button>
      <output aria-label="Synthetic delete calls">{calls}</output>
      <ConfirmDialog
        confirmLabel="Delete"
        description={
          project
            ? 'This removes the saved project from Hermes. Files, git repos, and worktrees stay untouched.'
            : `This will permanently delete “${name}”. This cannot be undone.`
        }
        destructive
        onClose={() => setOpen(false)}
        onConfirm={async () => {
          setCalls(value => value + 1)
          await new Promise(resolve => setTimeout(resolve, 150))
          if (params.has('error')) {
            throw new Error('Synthetic delete failed')
          }
        }}
        open={open}
        title={project ? 'Delete “Synthetic project”?' : 'Delete chat?'}
      />
      <Dialog onOpenChange={setFormOpen} open={formOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Synthetic settings form</DialogTitle>
          </DialogHeader>
          <label>
            Setting
            <input aria-label="Setting" />
          </label>
          <DialogFooter>
            <button onClick={() => setFormOpen(false)} type="button">
              Close form
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </RootTooltipProvider>
  )
}
createRoot(document.getElementById('root')!).render(<Fixture />)
