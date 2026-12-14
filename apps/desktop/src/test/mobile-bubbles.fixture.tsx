import '@/styles.css'
import '@/app/redesign/tokens/index.css'
import '@/app/redesign/portal-shell.css'
import '@/app/redesign/portal-floating.css'
import '@/app/redesign/portal-controls.css'
import '@/app/redesign/portal-typography.css'
import '@/components/assistant-ui/thread/redesign.css'
import '@/components/assistant-ui/thread/browser-message-bubbles.css'

import { AssistantRuntimeProvider, type ThreadMessage, useExternalStoreRuntime } from '@assistant-ui/react'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'

import { Thread } from '@/components/assistant-ui/thread'
import { RootTooltipProvider } from '@/components/ui/tooltip'

// Real thread and production CSS, entirely synthetic messages. No gateway/provider.
const params = new URLSearchParams(location.search)
document.documentElement.dataset.shell = 'portal'
document.documentElement.dataset.hermesDesktopHost = params.get('host') ?? 'browser'
document.documentElement.className = params.get('theme') ?? 'dark'
const metadata = { custom: {}, steps: [], unstable_annotations: [], unstable_data: [], unstable_state: null }
const at = new Date('2026-05-01T00:00:00Z')
function message(id: string, role: string, text: string) {
  return {
    id,
    role,
    content: [{ type: 'text', text }],
    createdAt: at,
    metadata,
    ...(role === 'assistant' ? { status: { type: 'complete', reason: 'stop' } } : {})
  } as ThreadMessage
}
const messages = [
  message('user-1', 'user', 'hi'),
  message('assistant-1', 'assistant', 'Halo. Ada yang bisa saya bantu?'),
  message('user-2', 'user', 'sdsd'),
  message('assistant-2', 'assistant', 'Sepertinya pesan tadi belum lengkap. Silakan kirim ulang.'),
  message('user-3', 'user', 'test')
]
if (params.has('scroll')) {
  const longReply = Array.from({ length: 35 }, (_, i) =>
    `Paragraph ${i + 1}. This synthetic reply makes a real scrollable conversation without provider calls.`
  ).join('\n\n')
  messages.splice(0, messages.length,
    message('user-1', 'user', 'hi'),
    message('assistant-1', 'assistant', longReply),
    message('user-2', 'user', 'test'),
    message('assistant-2', 'assistant', longReply)
  )
}
if (params.has('rich')) {
  messages.push(
    message(
      'assistant-rich',
      'assistant',
      '**Formatted** ' +
        'verylongunbrokenword'.repeat(20) +
        '\n\n| Name | Value |\n| --- | --- |\n| Example | 42 |\n\n```text\n' +
        'long_code_line_'.repeat(35) +
        '\n```'
    )
  )
}
function Fixture() {
  const [running, setRunning] = useState(params.has('running'))
  const runtime = useExternalStoreRuntime<ThreadMessage>({
    messages: running
      ? [
          ...messages,
          { ...message('assistant-live', 'assistant', 'Synthetic streaming reply'), status: { type: 'running' } }
        ]
      : messages,
    isRunning: running,
    onNew: async () => {},
    onEdit: async () => {},
    onCancel: async () => {
      setRunning(false)
    }
  })
  return (
    <RootTooltipProvider>
      <AssistantRuntimeProvider runtime={runtime}>
        <div className="relative flex h-full min-w-0 flex-col" data-chat-surface="">
          <Thread onCancel={() => setRunning(false)} onRestoreToMessage={() => {}} />
        </div>
      </AssistantRuntimeProvider>
    </RootTooltipProvider>
  )
}
createRoot(document.getElementById('root')!).render(<Fixture />)
