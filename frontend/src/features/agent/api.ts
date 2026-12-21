export interface Status {
  repo: string | null
  role: 'demo' | 'reader' | 'operator'
  tools: string[]
  indexed: boolean
  integrations: string[]
}

export interface Evidence {
  kind: 'code' | 'docs' | 'log' | 'issue' | 'commit' | 'pr'
  source: string
  text: string
  url?: string
  start_line?: number
  score?: number
}

export interface Investigation {
  demo: boolean
  question: string
  pr_number?: number
  logs?: string
}

export interface RunSummary {
  id: string
  repo: string
  demo: boolean
  created_at: string
  question: string
  status: 'pending' | 'read_only' | 'published' | 'rejected' | 'simulated' | 'publishing' | 'failed'
}

export interface Run extends RunSummary {
  evidence: Evidence[]
  pr: {
    number: number
    title: string
    head_sha: string
    url: string
    files: { path: string, additions: number, deletions: number, patch: string }[]
  } | null
  warnings: string[]
  report: {
    summary: string
    fix: string
    tests: { name: string, steps: string, expected: string }[]
    risk: { level: 'low' | 'medium' | 'high' | 'unknown', score: number, reasons: string[] }
    citations: number[]
    trace: { agent: string, detail: string }[]
    evaluation: { score: number, checks: { name: string, passed: boolean }[] }
    usage: { model: string, input_tokens: number, output_tokens: number, cost_usd: number | null }
    review: string
  }
  comment_url: string | null
}

export interface AuditEvent {
  time: string
  actor: string
  tool: string
  outcome: string
  detail: string
}

const base = (import.meta.env.VITE_AGENT_API_URL || '/api/v2').replace(/\/$/, '')

// Kept separate from the v1 Axios client to avoid sending OAuth tokens to the agent.
export function agentClient(key: string) {
  async function request<T>(path: string, body?: object): Promise<T> {
    const response = await fetch(base + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(key && { Authorization: 'Bearer ' + key }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
    }).catch(() => {
      throw new Error('Could not reach the engineering agent. Check the API connection.')
    })
    const data = await response.json().catch(() => {
      throw new Error('The agent did not return JSON. Check the FastAPI server and /api/v2 proxy.')
    })
    if (!response.ok) {
      const detail = data?.detail
      if (Array.isArray(detail)) {
        throw new Error(detail.map(error => error.msg).join(' • '))
      }
      throw new Error(typeof detail === 'string' ? detail : 'Request failed (' + response.status + ').')
    }
    return data
  }
  const runPath = (id: string) => '/runs/' + encodeURIComponent(id)
  return {
    status: () => request<Status>('/status'),
    index: () => request<{ files: number, chunks: number, provider: string }>('/index', {}),
    search: (demo: boolean, query: string) => request<{ results: Evidence[] }>('/search', { demo, query }),
    investigate: (input: Investigation) => request<Run>('/investigate', input),
    history: () => request<{ runs: RunSummary[] }>('/runs'),
    run: (id: string) => request<Run>(runPath(id)),
    decide: (id: string, action: 'approve' | 'reject') => request<Run>(runPath(id) + '/decision', { action }),
    audit: () => request<{ events: AuditEvent[] }>('/audit'),
  }
}
