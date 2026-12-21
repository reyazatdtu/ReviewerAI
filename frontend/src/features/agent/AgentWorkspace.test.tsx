import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AgentWorkspace from './AgentWorkspace'
import type { Run, Status } from './api'

const demo: Status = {
  role: 'demo', repo: null, indexed: false, integrations: [],
  tools: ['investigate', 'decide', 'audit', 'history', 'search'],
}

const run: Run = {
  id: 'example', demo: true, repo: 'demo/payments', created_at: '2026-01-01T12:00:00Z',
  question: 'Why do payments fail?', status: 'pending', warnings: [], comment_url: null,
  pr: { number: 42, title: 'Change timeout', head_sha: 'abcdef12', url: '', files: [] },
  evidence: [{ kind: 'code', source: 'payments.py', text: 'timeout = 500' }],
  report: {
    summary: 'Timeout too short', fix: 'Restore the timeout', citations: [1], trace: [],
    tests: [{ name: 'Slow payment', steps: 'Wait 1200ms', expected: 'Payment processed' }],
    risk: { level: 'high', score: 80, reasons: ['Risk to payments'] },
    evaluation: { score: 100, checks: [{ name: 'Cites evidence', passed: true }] },
    usage: { model: 'demo', input_tokens: 0, output_tokens: 0, cost_usd: 0 },
    review: 'Please restore the timeout and add regression tests.',
  },
}

const request = vi.fn()
function respond(data: unknown, status = 200) {
  request.mockResolvedValueOnce({ ok: status === 200, status, json: async () => data })
}

beforeEach(() => {
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('scrollTo', vi.fn())
  // Support jsdom versions that implement the element without the methods.
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    HTMLDialogElement.prototype.close = function () { this.open = false }
  }
  respond(demo)
})

afterEach(() => {
  request.mockReset()
  vi.unstubAllGlobals()
})

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

async function start() {
  render(<AgentWorkspace />)
  await waitFor(() => expect(screen.getByText('Run investigation').matches(':disabled')).toBe(false))
}

test('investigates the demo, shows evidence and waits for a separate approval', async () => {
  await start()
  respond(run)
  click('Run investigation')
  await screen.findByText(run.report.summary)
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
    demo: true, question: expect.stringContaining('payment failures'),
  })
  click(/Evidence/)
  screen.getByText('timeout = 500')
  click(/Test cases/)
  screen.getByText('Payment processed')
  click('Evaluation')
  screen.getByText('Cites evidence')
  click('Review draft')
  within(screen.getByRole('dialog')).getByText(run.report.review)
  expect(request).toHaveBeenCalledTimes(2)
  respond({ ...run, status: 'simulated' })
  click('Simulate approval')
  await screen.findByText('Approval simulated')
  expect(request).toHaveBeenLastCalledWith('/api/v2/runs/example/decision',
    expect.objectContaining({ method: 'POST', body: '{"action":"approve"}' }))
  expect(screen.queryByText('Review draft')).toBeNull()
})

test('keeps reader access in memory and hides live publication controls', async () => {
  await start()
  respond({ ...demo, role: 'reader', repo: 'org/project', tools: ['investigate', 'search'] })
  click('Connect')
  const input = screen.getByLabelText('Agent API key')
  fireEvent.change(input, { target: { value: 'reader-key' } })
  fireEvent.submit(input.closest('form')!)
  await screen.findByText('Live')
  expect(localStorage.getItem('authToken')).toBeNull()
  respond({ ...run, demo: false, repo: 'org/project' })
  fireEvent.change(screen.getByLabelText('Investigation question'), { target: { value: run.question } })
  fireEvent.change(screen.getByLabelText('Pull request number'), { target: { value: 42 } })
  click('Run investigation')
  await screen.findByText(run.report.summary)
  expect(request.mock.calls[2][1].headers.Authorization).toBe('Bearer reader-key')
  expect(JSON.parse(request.mock.calls[2][1].body)).toEqual({ demo: false, pr_number: 42, question: run.question })
  click('View comment')
  expect(screen.queryByText('Approve and post to GitHub')).toBeNull()
  expect(screen.queryByText('Reject')).toBeNull()
})

test('searches the index, hides unsafe evidence URLs and handles a failed search', async () => {
  await start()
  click('Code search')
  respond({ results: [{ ...run.evidence[0], url: 'javascript:alert(1)' }] })
  fireEvent.change(screen.getByLabelText('Search query'), { target: { value: 'gateway' } })
  click('Search')
  await screen.findByText('timeout = 500')
  expect(screen.queryByText('Open source')).toBeNull()
  respond({ detail: 'Search unavailable.' }, 502)
  click('Search')
  await screen.findByText('Search unavailable.')
  expect(screen.queryByText('timeout = 500')).toBeNull()
})
