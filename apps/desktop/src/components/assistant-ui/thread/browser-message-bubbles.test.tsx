import { readFileSync } from 'node:fs'

import type { ThreadMessage } from '@assistant-ui/react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { $showReasoning } from '@/store/reasoning-disclosure'

import {
  assistantMessage,
  stubThreadEnvironment,
  stubThreadViewportSize,
  ThreadRuntime,
  userMessage
} from '../test-utils'

import { Thread } from '.'

stubThreadEnvironment()
stubThreadViewportSize()
afterEach(() => {
  cleanup()
  window.document.head.querySelector('[data-test-bubbles]')?.remove()
  window.document.documentElement.removeAttribute('data-hermes-desktop-host')
  window.document.documentElement.removeAttribute('data-shell')
  window.document.documentElement.classList.remove('dark')
})

function installBubbleStyles() {
  const style = window.document.createElement('style')
  style.dataset.testBubbles = ''
  style.textContent = readFileSync('src/components/assistant-ui/thread/browser-message-bubbles.css', 'utf8')
  window.document.head.append(style)
  window.document.documentElement.dataset.hermesDesktopHost = 'browser'
  window.document.documentElement.dataset.shell = 'portal'
}

it('keeps errors, reasoning, tool cards and actions outside text bubbles', async () => {
  installBubbleStyles()
  $showReasoning.set(true)
  const reply = {
    ...assistantMessage(),
    content: [
      { type: 'reasoning', text: 'Inspecting the example' },
      { type: 'text', text: 'Visible answer' },
      {
        type: 'tool-call',
        toolCallId: 'terminal-example',
        toolName: 'terminal',
        args: { command: 'example' },
        argsText: '{"command":"example"}',
        result: { exit_code: 1, output: 'Synthetic tool failure' }
      }
    ],
    status: { type: 'incomplete', reason: 'error', error: 'Synthetic presentation error' }
  } as ThreadMessage
  const { container } = render(
    <ThreadRuntime messages={[userMessage(), reply]}>
      <Thread />
    </ThreadRuntime>
  )
  await screen.findByText('Visible answer')
  const error = await screen.findByRole('alert')
  expect(error.getAttribute('data-slot')).toBe('aui_error-card')
  expect(error.closest('[data-browser-assistant-bubble]')).toBeNull()
  fireEvent.click(container.querySelector('[data-slot="aui_turn-work-summary"] button')!)
  const tool = container.querySelector('[data-slot="tool-block"]')!
  expect(tool).not.toBeNull()
  expect(tool.closest('[data-browser-assistant-bubble]')).toBeNull()
  const disclosure = container.querySelector('[data-slot="aui_thinking-disclosure"]')!
  fireEvent.click(disclosure.querySelector('button')!)
  const reasoning = container.querySelector('[data-slot="aui_reasoning-text"]')
  expect(reasoning).not.toBeNull()
  expect(reasoning!.closest('[data-browser-assistant-bubble]')).toBeNull()
  expect(container.querySelectorAll('[data-browser-assistant-bubble]')).toHaveLength(1)
  expect(container.querySelector('[data-browser-assistant-bubble] [data-tool-call-id]')).toBeNull()
  expect(
    container.querySelector('[data-slot="aui_msg-actions"]')!.closest('[data-browser-assistant-bubble]')
  ).toBeNull()
  expect(getComputedStyle(error).borderRadius).not.toBe('1.25rem')
})

it('retains the live text surface through streaming and settling without blank continuation bubbles', async () => {
  installBubbleStyles()
  const running = {
    ...assistantMessage(),
    status: { type: 'running' },
    content: [{ type: 'text', text: 'First chunk' }]
  } as ThreadMessage
  const { container, rerender } = render(
    <ThreadRuntime messages={[running]}>
      <Thread />
    </ThreadRuntime>
  )
  await screen.findByText('First chunk')
  const bubble = container.querySelector('[data-browser-assistant-bubble]')
  const settled = {
    ...running,
    status: { type: 'complete', reason: 'stop' },
    content: [{ type: 'text', text: 'First chunk completed' }]
  } as ThreadMessage
  rerender(
    <ThreadRuntime messages={[settled]}>
      <Thread />
    </ThreadRuntime>
  )
  await screen.findByText('First chunk completed')
  expect(container.querySelector('[data-browser-assistant-bubble]')).toBe(bubble)
  const empty = { ...settled, id: 'empty-continuation', content: [{ type: 'text', text: ' ' }] } as ThreadMessage
  rerender(
    <ThreadRuntime messages={[settled, empty]}>
      <Thread />
    </ThreadRuntime>
  )
  expect(container.querySelectorAll('[data-browser-assistant-bubble]')).toHaveLength(1)
})

it('sizes and aligns rounded neutral bubbles only in the browser Portal shell', async () => {
  installBubbleStyles()
  const { container } = render(
    <ThreadRuntime messages={[userMessage(), assistantMessage()]}>
      <Thread />
    </ThreadRuntime>
  )
  await screen.findByText('done')
  const user = container.querySelector<HTMLElement>('.composer-human-message')!
  const userActions = container.querySelector<HTMLElement>('[data-slot="aui_user-bubble-actions"]')!
  const assistant = container.querySelector<HTMLElement>('[data-browser-assistant-bubble]')!
  expect(getComputedStyle(assistant).width).toBe('fit-content')
  expect(getComputedStyle(assistant).maxWidth).toBe('min(100%, 48rem)')
  expect(getComputedStyle(assistant).marginRight).toBe('auto')
  expect(getComputedStyle(userActions).alignSelf).toBe('flex-end')
  expect(getComputedStyle(userActions).width).toBe('fit-content')
  for (const bubble of [user, assistant]) {
    expect(getComputedStyle(bubble).borderRadius).toBe('1.25rem')
    expect(getComputedStyle(bubble).padding).toBe('0.75rem 1rem')
    expect(getComputedStyle(bubble).boxSizing).toBe('border-box')
  }
  window.document.documentElement.dataset.hermesDesktopHost = 'electron'
  expect(getComputedStyle(assistant).borderRadius).not.toBe('1.25rem')
  expect(getComputedStyle(user).borderRadius).not.toBe('1.25rem')
  window.document.documentElement.dataset.hermesDesktopHost = 'browser'
  window.document.documentElement.dataset.shell = 'classic'
  expect(getComputedStyle(assistant).width).not.toBe('fit-content')
})

it('marks only assistant prose as a bubble while preserving rich Markdown and message actions', async () => {
  installBubbleStyles()
  const reply = {
    ...assistantMessage(),
    content: [
      {
        type: 'text' as const,
        text: 'A **formatted** reply with `inline code`.\n\n| Name | Value |\n| --- | --- |\n| Example | 42 |\n\n```text\nlong code line\n```'
      }
    ]
  } as ThreadMessage
  const { container } = render(
    <ThreadRuntime messages={[userMessage(), reply]}>
      <Thread />
    </ThreadRuntime>
  )
  const prose = (await screen.findByText('formatted')).closest('.aui-md')
  expect(prose?.closest('[data-slot="aui_assistant-message-content"]')).not.toBeNull()
  expect(prose?.hasAttribute('data-browser-assistant-bubble')).toBe(true)
  expect(prose?.querySelector('[data-streamdown="strong"]')?.textContent).toBe('formatted')
  expect(prose?.querySelector('code')?.textContent).toBe('inline code')
  expect(prose?.querySelector('table')).not.toBeNull()
  expect(getComputedStyle(prose!.querySelector('.aui-md-table')!).overflowX).toBe('auto')
  expect(getComputedStyle(prose!.querySelector('pre')!).overflowX).toBe('auto')
  expect(await screen.findByText('long code line')).toBeTruthy()
  expect(container.querySelector('[data-slot="aui_user-bubble-actions"] .composer-human-message')).not.toBeNull()
  expect(container.querySelector('[data-slot="aui_msg-actions"]')).not.toBeNull()
})
