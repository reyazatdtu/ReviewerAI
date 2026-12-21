import { useRef, useState } from 'react'
import {
  Activity, ArrowRight, ArrowUpRight, ChevronDown, FileCode, FlaskConical, Github,
  GitPullRequest, Paperclip, ScrollText, Search, ShieldCheck, SquareTerminal,
} from 'lucide-react'
import type { Investigation, Status } from './api'
import branches from './branches.svg'

const sample = 'Investigate why the latest deployment caused payment failures. Identify the relevant code changes and suggest a fix with test cases.'
const pullRequest = 'Which changes in this pull request are most likely to cause a regression? Recommend how to reduce that risk.'

interface Props {
  status: Status | null
  demo: boolean
  selectMode: (demo: boolean) => void
  connect: () => void
}

export function Repository({ status, demo, selectMode, connect }: Props) {
  return <div className="ra-row">
    <label className="ra-repo">
      <Github size={16} />
      <span>{demo ? 'demo/payments' : status?.repo}</span>
      <ChevronDown size={14} />
      <select aria-label="Repository" value={demo ? 'demo' : 'live'}
        onChange={e => e.target.value === 'connect' ? connect() : selectMode(e.target.value === 'demo')}>
        <option value="demo">demo/payments</option>
        {status?.repo && status.role !== 'demo' && <option value="live">{status.repo}</option>}
        <option value="connect">Manage connection…</option>
      </select>
    </label>
    {demo ? <span className="ra-tag">Demo</span> : <span className="ra-tag ra-amber">Live</span>}
  </div>
}

const templates = [
  {
    title: 'Trace a failure', icon: Activity, color: 'ra-amber',
    description: 'Correlate incidents with recent commits and logs.',
    prompt: 'What caused the errors in the logs after deployment? Find the related change and propose a fix.',
  },
  {
    title: 'Assess PR risk', icon: GitPullRequest, color: 'ra-indigo',
    description: 'Check for regressions before merging a change.',
    prompt: pullRequest,
  },
  {
    title: 'Generate test cases', icon: FlaskConical, color: 'ra-teal',
    description: 'Outline test steps, edge cases and expected results.',
    prompt: 'Generate regression tests for the latest changes. Include edge cases and expected results.',
  },
]

export function Composer({ submit, pr, ...props }: Props & {
  submit: (input: Investigation) => void
  pr: string
}) {
  const { demo, status } = props
  const [question, setQuestion] = useState(demo ? sample : pr ? pullRequest : '')
  const [number, setNumber] = useState(pr)
  const [logs, setLogs] = useState('')
  const [expanded, setExpanded] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const canRun = status && (demo || status.tools.includes('investigate'))
  const invalid = !canRun || question.trim().length < 3
  return <>
    <div className="ra-hero">
      <div>
        <h1>New investigation</h1>
        <p>Trace an issue to the code behind it and review a proposed fix.</p>
      </div>
      <img src={branches} alt="" />
    </div>
    <form className="ra-composer" onSubmit={e => {
      e.preventDefault()
      if (invalid) return
      submit({
        demo, question: question.trim(),
        ...(!demo && number ? { pr_number: Number(number) } : {}),
        ...(!demo && logs.trim() ? { logs: logs.trim() } : {}),
      })
    }}>
      <div className="ra-row ra-between">
        <Repository {...props} />
        <label className="ra-row ra-pr"><GitPullRequest size={16} />
          {demo ? 'PR #42' : <>PR #<input type="number" aria-label="Pull request number"
            placeholder="Optional" min={1} max={2147483647}
            value={number} onChange={e => setNumber(e.target.value)} /></>}
        </label>
      </div>
      <div className="ra-prompt">
        <SquareTerminal className="ra-teal" size={21} />
        <textarea ref={input} aria-label="Investigation question" rows={3}
          placeholder="What should the agent investigate?" minLength={3} maxLength={1000}
          value={question} onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') e.currentTarget.form?.requestSubmit()
          }} />
      </div>
      {!demo && expanded && <textarea className="ra-input ra-logs" rows={5}
        aria-label="Logs" placeholder="Paste relevant logs here. Remove secrets and personal data first."
        maxLength={12000} value={logs} onChange={e => setLogs(e.target.value)} />}
      <div className="ra-row ra-between">
        {demo ? <span className="ra-row ra-muted"><ScrollText />Sample logs included</span> :
          <button className="ra-btn" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <Paperclip />{expanded ? 'Collapse logs' : logs ? 'Edit logs' : 'Add logs'}
          </button>}
        <button type="submit" className="ra-btn ra-primary" disabled={invalid}>
          Run investigation <ArrowRight />
        </button>
      </div>
    </form>
    <p className="ra-note"><ShieldCheck />{demo
      ? 'This demo uses a sample incident. No data is sent to external services.'
      : 'Only an approved review can be posted to GitHub. Your configured model may process repository data and logs.'}</p>
    <h2 className="ra-section">Investigation templates</h2>
    <div className="ra-templates">
      {templates.map(({ title, icon: Icon, description, prompt, color }, i) =>
        <button className="ra-card" key={title} onClick={() => {
          setQuestion(demo && !i ? sample : prompt)
          input.current?.focus()
        }}>
          <div className="ra-row ra-between">
            <span className={'ra-icon ' + color}><Icon size={19} /></span><ArrowUpRight className="ra-muted" />
          </div>
          <strong>{title}</strong><p>{description}</p>
        </button>
      )}
    </div>
  </>
}

export function SearchBox({ submit, ...props }: Props & { submit: (query: string) => void }) {
  const [query, setQuery] = useState('')
  const { demo, status, connect } = props
  return <>
    <h1>Code search</h1>
    <p>Find relevant code and documentation by meaning across the indexed repository.</p>
    <form className="ra-card ra-stack" onSubmit={e => {
      e.preventDefault()
      if (query.trim().length >= 2) submit(query.trim())
    }}>
      <Repository {...props} />
      <div className="ra-row">
        <input className="ra-input" type="search" aria-label="Search query" placeholder={demo ? 'e.g. payment gateway timeouts' : 'Describe code to find…'}
          value={query} onChange={e => setQuery(e.target.value)} minLength={2} maxLength={500} required />
        <button className="ra-btn ra-primary" type="submit"
          disabled={query.trim().length < 2 || !status || (!demo && !status.tools.includes('search'))}><Search />Search</button>
      </div>
      {!demo && !status?.indexed && <button type="button" className="ra-link" onClick={connect}>
        <FileCode />Repository not indexed. Manage index
      </button>}
    </form>
  </>
}
