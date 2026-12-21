import { useEffect, useState } from 'react'
import {
  ArrowLeft, ArrowRight, ChevronRight, CircleAlert, Database, History, KeyRound, LoaderCircle,
  RefreshCw, ScrollText, Search, Settings2, Workflow,
} from 'lucide-react'
import { agentClient, type AuditEvent, type Evidence, type Run, type RunSummary, type Status } from './api'
import { Composer, SearchBox } from './Composer'
import Report, { dateLabel, RunStatus, SourceList } from './Report'
import './agent.css'

const navigation = [
  { name: 'Investigate', icon: Workflow },
  { name: 'Code search', icon: Search },
  { name: 'History', icon: History },
  { name: 'Audit log', icon: ScrollText },
] as const

type Page = typeof navigation[number]['name'] | 'Connection'

const params = new URLSearchParams(window.location.search)
const source = params.get('repo')
const pr = params.get('pr') || ''
const matches = (status: Status | null) => Boolean(source && status?.role !== 'demo' &&
  status?.repo?.toLowerCase() === source.toLowerCase())

export default function AgentWorkspace() {
  const [page, setPage] = useState<Page>('Investigate')
  const [key, setKey] = useState('')
  const [status, setStatus] = useState<Status | null>(null)
  const [selection, setSelection] = useState<boolean | null>(null)
  const [loading, setLoading] = useState('Connecting to the agent…')
  const [error, setError] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [results, setResults] = useState<Evidence[] | null>(null)
  const [history, setHistory] = useState<RunSummary[]>([])
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [indexNote, setIndexNote] = useState('')
  const demo = selection ?? !matches(status)
  const api = agentClient(key)

  useEffect(() => {
    let active = true
    agentClient('').status()
      .then(info => { if (active) setStatus(info) })
      .catch(err => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading('') })
    return () => { active = false }
  }, [])

  async function perform(label: string, operation: () => Promise<void>) {
    if (loading) return
    setLoading(label)
    setError('')
    try {
      await operation()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.')
    } finally {
      setLoading('')
      window.scrollTo?.(0, 0)
    }
  }

  function reset() {
    setRun(null)
    setResults(null)
    setHistory([])
    setEvents([])
    setIndexNote('')
    setError('')
  }

  function navigate(next: Page) {
    reset()
    setPage(next)
    if (next === 'History') perform('Loading investigations…', async () => setHistory((await api.history()).runs))
    if (next === 'Audit log') perform('Loading audit log…', async () => setEvents((await api.audit()).events))
  }

  function connect(token: string) {
    reset()
    if (!token) {
      setKey('')
      setStatus(null)
      setSelection(true)
    }
    perform('Checking connection…', async () => {
      const info = await agentClient(token).status()
      setKey(token)
      setStatus(info)
      setSelection(info.role === 'demo' || !info.repo)
      if (token) setPage('Investigate')
    })
  }

  const repoProps = {
    demo, status,
    selectMode: (value: boolean) => { setSelection(value); setResults(null); setError('') },
    connect: () => navigate('Connection'),
  }
  const canIndex = status?.role === 'operator' && status.repo && status.tools.includes('index')

  return <div className="ra">
    <header className="ra-header">
      <div>
        <div className="ra-brand">
          <img src="/favicon.svg" width={31} height={31} alt="" />
          ReviewerAI <span className="ra-version">2.0</span>
        </div>
        <nav aria-label="Agent workspace">
          {navigation.map(({ name, icon: Icon }) =>
            <button className="ra-nav" key={name} aria-current={page === name ? 'page' : undefined}
              onClick={() => navigate(name)} disabled={!!loading}><Icon />{name}</button>)}
        </nav>
        <button className="ra-btn ra-connect" disabled={!!loading} onClick={() => navigate('Connection')}>
          <Settings2 />{key ? status?.role : 'Connect'}
        </button>
      </div>
    </header>
    <main className={run ? 'ra-wide' : ''}>
      {loading && <p className="ra-loading" role="status"><LoaderCircle />{loading}</p>}
      {error && <div className="ra-alert" role="alert"><CircleAlert />{error}
        {!status && <button className="ra-link" onClick={() => connect('')}><RefreshCw />Retry</button>}
      </div>}
      <fieldset disabled={!!loading}>
        {run ? <Report key={run.id} run={run}
          canDecide={run.demo || !!(status?.role === 'operator' && status.tools.includes('decide'))}
          goBack={() => navigate(page)}
          decide={action => perform('Recording decision…', async () => {
            try {
              setRun(await api.decide(run.id, action))
            } catch (err) {
              // A stale PR or ambiguous publication result can consume the decision.
              // Refresh the saved state without retrying the write.
              setRun(await api.run(run.id).catch(() => null))
              throw err
            }
          })} />
          : <>
            {page === 'Investigate' && <>
              {source && status && !matches(status) && <p className="ra-alert">
                <CircleAlert />Connect to an agent configured for {source} to investigate that PR.
                <button className="ra-link" onClick={repoProps.connect}>Connection</button>
              </p>}
              <Composer key={String(demo)} {...repoProps} pr={matches(status) && !demo ? pr : ''}
                submit={input => perform('Investigating changes and evaluating the response…',
                  async () => setRun(await api.investigate(input)))} />
            </>}
            {page === 'Code search' && <>
              <SearchBox {...repoProps} key={String(demo)}
                submit={query => {
                  setResults(null)
                  perform('Searching the index…', async () => setResults((await api.search(demo, query)).results))
                }} />
              {results && <>
                <h2 className="ra-section">{results.length ? results.length + ' matches' : 'No matches found'}</h2>
                <SourceList items={results} />
              </>}
            </>}
            {(page === 'History' || page === 'Audit log') && <>
              <header className="ra-row ra-between ra-title">
                <h1>{page}</h1><button className="ra-btn" onClick={() => navigate(page)}><RefreshCw />Refresh</button>
              </header>
              {page === 'History' ? <div className="ra-stack">
                {!loading && !error && !history.length && <p>No investigations yet.</p>}
                {history.map(item => <button className="ra-card ra-item" key={item.id}
                  onClick={() => perform('Loading report…', async () => setRun(await api.run(item.id)))}>
                  <div className="ra-row"><code>{item.repo}</code>
                    <span className="ra-muted">{dateLabel(item.created_at)}</span>
                    <RunStatus status={item.status} />
                  </div>
                  <div className="ra-row ra-between"><strong>{item.question}</strong><ChevronRight /></div>
                </button>)}
              </div> : <div className="ra-stack">
                {!loading && !error && !events.length && <p>No activity recorded.</p>}
                {events.map((event, i) => <article className="ra-card" key={i}>
                  <div className="ra-row">
                    <code>{event.tool}</code>
                    <span className="ra-tag">{event.outcome}</span>
                    <span className="ra-muted">{event.actor} · {dateLabel(event.time)}</span>
                  </div>
                  {event.detail && <p>{event.detail}</p>}
                </article>)}
              </div>}
            </>}
            {page === 'Connection' && <>
              <h1>Connection</h1>
              <p>Use your server’s API key to investigate a live repository.</p>
              <div className="ra-stack">
                <section className="ra-card">
                  <h2><KeyRound />Agent access <span className="ra-tag">{status?.role || 'Offline'}</span></h2>
                  {key ? <button className="ra-btn" onClick={() => connect('')}>Disconnect</button> :
                    <form onSubmit={e => {
                      e.preventDefault()
                      const token = String(new FormData(e.currentTarget).get('key')).trim()
                      if (token) connect(token)
                    }}>
                      <div className="ra-row">
                        <input className="ra-input" type="password" name="key" autoComplete="off"
                          aria-label="Agent API key" placeholder="Agent API key" required />
                        <button className="ra-btn ra-primary" type="submit">Connect <ArrowRight /></button>
                      </div>
                      <p>The key stays in memory until you disconnect or reload. Use a ReviewerAI key, never a GitHub token.</p>
                    </form>}
                </section>
                {status && <section className="ra-card">
                  <h2><Database />Live repository</h2>
                  {status.role !== 'demo' && status.repo ? <>
                    <p className="ra-row"><code>{status.repo}</code>
                      <span className="ra-tag">{status.indexed ? 'Indexed' : 'Not indexed'}</span></p>
                    {canIndex ? <>
                      <p>Replace the index with the latest files from the default branch using the configured embedding provider.</p>
                      <button className="ra-btn" onClick={() => {
                        setIndexNote('')
                        perform('Indexing the repository…', async () => {
                          const data = await api.index()
                          setIndexNote(`${data.files} files · ${data.chunks} chunks · ${data.provider}`)
                          setStatus({ ...status, indexed: true })
                        })
                      }}><RefreshCw />{status.indexed ? 'Rebuild index' : 'Build index'}</button>
                      {indexNote && <p role="status">{indexNote}</p>}
                    </> : <p>An operator can build or refresh the repository index.</p>}
                    <button className="ra-link" onClick={() => { setSelection(false); navigate('Investigate') }}>
                      Investigate this repo <ArrowRight />
                    </button>
                  </> : <p>Live access requires a repository and credentials configured on the server.</p>}
                  <dl><dt>Tools</dt><dd>{status.tools.join(', ') || 'None'}</dd>
                    <dt>Integrations</dt><dd>{status.integrations.join(', ') || 'None'}</dd></dl>
                </section>}
                <button className="ra-link" onClick={() => { setSelection(true); navigate('Investigate') }}>
                  <ArrowLeft />Use the demo
                </button>
              </div>
            </>}
          </>}
      </fieldset>
      {import.meta.env.VITE_AGENT_STANDALONE !== 'true' &&
        <footer><a className="ra-link" href="/"><ArrowLeft />Back to ReviewerAI</a></footer>}
    </main>
  </div>
}
