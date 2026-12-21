import { useRef, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, BookOpen, Check, CheckCircle2, CircleAlert, CircleDot,
  Code2, FileText, FlaskConical, GitCommitHorizontal, GitPullRequest, ListChecks,
  MessageSquareText, ScrollText, ShieldCheck, X,
} from 'lucide-react'
import type { Evidence, Run, RunSummary } from './api'

const sources = {
  code: Code2, issue: CircleDot, docs: BookOpen,
  commit: GitCommitHorizontal, log: ScrollText, pr: GitPullRequest,
}

export function SourceList({ items, citations = [] }: { items: Evidence[], citations?: number[] }) {
  return <div className="ra-stack">
    {items.map((item, index) => {
      const Icon = sources[item.kind] || FileText
      return <details className="ra-card ra-source" key={index} open={index === 0 || citations.includes(index + 1)}>
        <summary>
          <span className="ra-row">
            <span className="ra-label">[{index + 1}]</span>
            <Icon className="ra-teal" />
            <code>{item.source}{item.start_line ? ':' + item.start_line : ''}</code>
            {citations.includes(index + 1) && <span className="ra-tag">Cited</span>}
            {item.score != null && <span className="ra-muted">Score {item.score.toFixed(3)}</span>}
          </span>
        </summary>
        <pre>{item.text}</pre>
        <ExternalLink url={item.url}>Open source</ExternalLink>
      </details>
    })}
  </div>
}

function ExternalLink({ url, children }: { url?: string | null, children: string }) {
  return url && /^https:\/\//i.test(url)
    ? <a className="ra-link" href={url} rel="noopener noreferrer" target="_blank">{children}<ArrowUpRight size={15} /></a>
    : null
}

const statuses = {
  pending: 'Awaiting review', read_only: 'Read only', simulated: 'Approval simulated',
  publishing: 'Publishing', published: 'Published', rejected: 'Rejected', failed: 'Publish failed',
}

export function RunStatus({ status }: Pick<RunSummary, 'status'>) {
  return <span className={'ra-tag ' + (status === 'pending' ? 'ra-amber' : '')}>{statuses[status]}</span>
}

export function dateLabel(date: string) {
  return new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

interface Props {
  run: Run
  canDecide: boolean
  decide: (action: 'approve' | 'reject') => void
  goBack: () => void
}

export default function Report({ run, canDecide, decide, goBack }: Props) {
  const [tab, setTab] = useState('Findings')
  const dialog = useRef<HTMLDialogElement>(null)
  const { report, pr, demo } = run
  const { risk, usage, evaluation, tests } = report
  const tabs = [
    ['Findings', null], ['Evidence', run.evidence.length], ['Test cases', tests.length],
    ...(pr ? [['Files', pr.files.length]] as const : []), ['Evaluation', null],
  ] as const
  const reviewOpen = canDecide && run.status === 'pending'
  const showDialog = () => dialog.current?.showModal()
  function confirm(action: 'approve' | 'reject') {
    dialog.current?.close()
    decide(action)
  }

  return <>
    <div className="ra-row ra-between">
      <button className="ra-link" onClick={goBack}><ArrowLeft />Back</button>
      <span className="ra-muted">{dateLabel(run.created_at)}</span>
    </div>
    <header className="ra-run">
      <div className="ra-row">
        <code>{run.repo}</code>
        {pr && <span className="ra-row"><GitPullRequest />#{pr.number}</span>}
        {demo && <span className="ra-tag">Demo</span>}
        <RunStatus status={run.status} />
      </div>
      <h1>{run.question}</h1>
      {pr && <p className="ra-row">{pr.title} <code>{pr.head_sha.slice(0, 8)}</code>
        {!demo && <ExternalLink url={pr.url}>View PR</ExternalLink>}</p>}
    </header>
    {run.warnings.map((text, i) => <p className="ra-alert" key={i}><CircleAlert />{text}</p>)}
    <div className="ra-split">
      <div>
        <nav className="ra-tabs" aria-label="Report sections">
          {tabs.map(([name, count]) => <button className="ra-nav" aria-current={tab === name ? 'page' : undefined}
            onClick={() => setTab(name)} key={name}>{name}{count != null && <small>{count}</small>}</button>)}
        </nav>
        {tab === 'Findings' && <div className="ra-stack">
          <section className="ra-card">
            <h2><ListChecks className="ra-teal" />Diagnosis</h2>
            <p className="ra-copy">{report.summary}</p>
            {!!report.citations.length && <button className="ra-link" onClick={() => setTab('Evidence')}>
              View {report.citations.length} cited sources<ArrowUpRight />
            </button>}
          </section>
          <section className="ra-card">
            <h2><Code2 className="ra-teal" />Proposed fix</h2>
            <p className="ra-copy">{report.fix}</p>
            <button className="ra-link" onClick={() => setTab('Test cases')}>
              See test cases<ArrowUpRight />
            </button>
          </section>
        </div>}
        {tab === 'Evidence' && (run.evidence.length
          ? <SourceList items={run.evidence} citations={report.citations} />
          : <p>No evidence retrieved.</p>)}
        {tab === 'Test cases' && <div className="ra-stack">
          <p className="ra-muted">Generated for review. These cases have not been executed.</p>
          {tests.map((test, i) => <section className="ra-card" key={i}>
            <h2><FlaskConical className="ra-teal" />{test.name}</h2>
            <p className="ra-copy">{test.steps}</p>
            <h3>Expected result</h3>
            <p className="ra-copy">{test.expected}</p>
          </section>)}
        </div>}
        {tab === 'Files' && pr && <div className="ra-stack">
          {!pr.files.length && <p>No file changes available.</p>}
          {pr.files.map(file => <details open key={file.path} className="ra-card ra-source">
            <summary><span className="ra-row"><code>{file.path}</code>
              <span className="ra-teal">+{file.additions}</span><span className="ra-red">−{file.deletions}</span>
            </span></summary>
            <pre>{file.patch || 'Patch unavailable'}</pre>
          </details>)}
        </div>}
        {tab === 'Evaluation' && <div className="ra-stack">
          <section className="ra-card">
            <h2><ShieldCheck className="ra-teal" />Response quality · {evaluation.score}/100</h2>
            {evaluation.checks.map((item, i) => <p className="ra-row" key={i}>
              {item.passed ? <CheckCircle2 className="ra-teal" aria-label="Passed" /> : <CircleAlert className="ra-amber" aria-label="Failed" />}
              {item.name}
            </p>)}
          </section>
          <section className="ra-card">
            <h2>Agent activity</h2>
            {report.trace.map((step, i) => <div key={i} className="ra-step">
              <h3>{step.agent}</h3><p>{step.detail}</p>
            </div>)}
          </section>
        </div>}
      </div>
      <aside className="ra-stack">
        <section className="ra-card">
          <div className="ra-row ra-between">
            <h2>PR risk</h2>
            <span className={'ra-tag ra-' + risk.level}>{risk.level} {risk.level !== 'unknown' && ' · ' + risk.score + '/100'}</span>
          </div>
          {risk.level !== 'unknown' && <div className={'ra-meter ra-' + risk.level}><div style={{ width: risk.score + '%' }} /></div>}
          <ul>{risk.reasons.map((reason, i) => <li key={i}>{reason}</li>)}</ul>
        </section>
        <section className="ra-card">
          <h2>Review comment</h2>
          <p>{demo ? 'This simulation makes no changes on GitHub.' :
            run.status === 'pending' ? 'Only an operator can publish the draft to GitHub.' : statuses[run.status]}</p>
          <button className={'ra-btn ' + (reviewOpen ? 'ra-primary' : '')} onClick={showDialog}>
            <MessageSquareText />{reviewOpen ? 'Review draft' : 'View comment'}
          </button>
          <ExternalLink url={run.comment_url}>Open comment</ExternalLink>
        </section>
        <section className="ra-card">
          <h2>Model usage</h2>
          <dl>
            <dt>Model</dt><dd>{usage.model}</dd>
            <dt>Tokens in / out</dt><dd>{usage.input_tokens.toLocaleString()} / {usage.output_tokens.toLocaleString()}</dd>
            <dt>Estimated cost</dt><dd>{usage.cost_usd == null ? 'Unavailable' : '$' + usage.cost_usd.toFixed(6)}</dd>
          </dl>
        </section>
      </aside>
    </div>
    <dialog className="ra-dialog ra-card" ref={dialog} aria-labelledby="review-title">
      <div className="ra-row ra-between">
        <h2 id="review-title">Review comment · {run.repo} {pr && '#' + pr.number}</h2>
        <button className="ra-btn" onClick={() => dialog.current?.close()} aria-label="Close"><X /></button>
      </div>
      <pre>{report.review}</pre>
      {reviewOpen && <>
        <p>{demo ? 'Simulate this decision on the sample pull request. Nothing will be posted.' :
          'Approving posts the exact text above as a comment on this pull request.'}</p>
        <div className="ra-row">
          <button className="ra-btn" onClick={() => confirm('reject')}>Reject</button>
          <button className="ra-btn ra-primary" onClick={() => confirm('approve')}>
            <Check />{demo ? 'Simulate approval' : 'Approve and post to GitHub'}
          </button>
        </div>
      </>}
    </dialog>
  </>
}
