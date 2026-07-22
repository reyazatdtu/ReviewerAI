import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Editor from '@monaco-editor/react';
import { 
  ArrowLeft, 
  Cpu, 
  Loader2, 
  ShieldAlert, 
  CheckCircle2, 
  AlertTriangle, 
  Info,
  ChevronDown,
  ChevronUp,
  FileCode,
  Gauge,
  Github
} from 'lucide-react';

export default function PRDetails() {
  const { owner, repo, number } = useParams();
  const navigate = useNavigate();
  const editorRef = useRef(null);

  const [diff, setDiff] = useState('');
  const [loadingDiff, setLoadingDiff] = useState(true);
  const [reviewResult, setReviewResult] = useState(null);
  const [loadingReview, setLoadingReview] = useState(false);
  const [activeReviewId, setActiveReviewId] = useState(null);
  const [error, setError] = useState(null);
  const [publishingReview, setPublishingReview] = useState(false);
  const [publishSuccess, setPublishSuccess] = useState(false);

  // Load diff content
  useEffect(() => {
    setLoadingDiff(true);
    axios.get(`/api/github/repos/${owner}/${repo}/pulls/${number}/diff`)
      .then(res => {
        setDiff(res.data.diff || '');
        setLoadingDiff(false);
      })
      .catch(err => {
        console.error('Failed to load PR diff:', err);
        setError('Failed to fetch the Pull Request diff from GitHub.');
        setLoadingDiff(false);
      });
  }, [owner, repo, number]);

  // Handle editor mount
  function handleEditorDidMount(editor, monaco) {
    editorRef.current = editor;
  }

  // Handle running AI Review
  const runAIReview = () => {
    setLoadingReview(true);
    setError(null);
    axios.post(`/api/reviews/repos/${owner}/${repo}/pulls/${number}`, { diff })
      .then(res => {
        setReviewResult(res.data);
        setLoadingReview(false);
      })
      .catch(err => {
        console.error('AI Review request failed:', err);
        setError(err.response?.data?.error || 'AI Code Review failed. Verify your backend keys.');
        setLoadingReview(false);
      });
  };

  // Handle publishing AI Review comments to GitHub
  const publishToGitHub = () => {
    setPublishingReview(true);
    setPublishSuccess(false);
    setError(null);
    axios.post(`/api/reviews/repos/${owner}/${repo}/pulls/${number}/publish`, { reviewResult })
      .then(() => {
        setPublishingReview(false);
        setPublishSuccess(true);
      })
      .catch(err => {
        console.error('Failed to publish comments:', err);
        setError(err.response?.data?.error || 'Failed to submit review comments to GitHub.');
        setPublishingReview(false);
      });
  };

  // Scroll editor to a specific line and highlight it
  const jumpToLine = (lineNumber) => {
    if (!editorRef.current) return;
    
    // Scroll and position cursor
    editorRef.current.revealLineInCenter(lineNumber);
    editorRef.current.setPosition({ lineNumber, column: 1 });
    editorRef.current.focus();
  };

  // Helper to color severity badges
  const getSeverityStyle = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
        return {
          bg: 'bg-red-500/10 border-red-500/25 text-red-400',
          icon: <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
        };
      case 'warning':
        return {
          bg: 'bg-amber-500/10 border-amber-500/25 text-amber-400',
          icon: <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
        };
      default:
        return {
          bg: 'bg-blue-500/10 border-blue-500/25 text-blue-400',
          icon: <Info className="w-3.5 h-3.5 text-blue-400" />
        };
    }
  };

  // Helper to color score badge
  const getScoreColor = (score) => {
    if (score >= 90) return 'text-emerald-400 border-emerald-500/20 bg-emerald-500/5';
    if (score >= 75) return 'text-amber-400 border-amber-500/20 bg-amber-500/5';
    return 'text-red-400 border-red-500/20 bg-red-500/5';
  };

  return (
    <div className="min-h-screen bg-brand-bg-dark text-zinc-200 flex flex-col h-screen overflow-hidden">
      {/* Header */}
      <header className="border-b border-brand-border-dark bg-brand-card-dark/65 backdrop-blur-md px-6 py-3.5 flex justify-between items-center sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => navigate('/')}
            className="p-1.5 hover:bg-zinc-800 rounded-lg border border-brand-border-dark transition text-zinc-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-white leading-none">PR #{number} Review</h1>
            <span className="text-2xs text-zinc-500 font-mono">{owner}/{repo}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={runAIReview}
            disabled={loadingReview || loadingDiff}
            className="flex items-center gap-2 text-xs font-semibold bg-brand-primary hover:bg-violet-600 disabled:bg-violet-800/50 text-white px-4 py-2 rounded-lg border border-brand-primary/20 hover:border-brand-primary disabled:border-brand-primary/10 transition cursor-pointer"
          >
            {loadingReview ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Analyzing Diff...
              </>
            ) : (
              <>
                <Cpu className="w-3.5 h-3.5" />
                Run AI Review
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Workspace split */}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Left Side: Code Diff Viewer (Monaco Editor) */}
        <section className="flex-1 flex flex-col border-r border-brand-border-dark relative">
          <div className="bg-zinc-950 px-4 py-2 border-b border-brand-border-dark flex items-center justify-between text-2xs text-zinc-400 font-mono">
            <span className="flex items-center gap-1.5">
              <FileCode className="w-3.5 h-3.5 text-brand-secondary" />
              Unified Git Diff
            </span>
          </div>
          
          <div className="flex-1 bg-[#1e1e1e]">
            {loadingDiff ? (
              <div className="h-full flex justify-center items-center">
                <Loader2 className="w-8 h-8 text-brand-primary animate-spin" />
              </div>
            ) : (
              <Editor
                height="100%"
                language="diff"
                theme="vs-dark"
                value={diff}
                onMount={handleEditorDidMount}
                options={{
                  readOnly: true,
                  minimap: { enabled: true },
                  scrollBeyondLastLine: false,
                  fontSize: 13,
                  lineNumbers: 'on',
                  renderSideBySide: false,
                  fontFamily: 'Fira Code, Menlo, Monaco, Consolas, monospace',
                  wordWrap: 'on'
                }}
              />
            )}
          </div>
        </section>

        {/* Right Side: AI Review Report Panel */}
        <aside className="w-[420px] bg-brand-card-dark/40 flex flex-col overflow-y-auto">
          {error && (
            <div className="m-4 bg-red-500/10 border border-red-500/20 text-red-400 p-4 rounded-xl text-xs flex gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!reviewResult ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-8">
              <div className="bg-brand-primary/10 border border-brand-primary/20 p-4 rounded-full mb-4">
                <Cpu className="w-8 h-8 text-brand-primary" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-300">Ready for Review</h3>
              <p className="text-xs text-zinc-500 mt-2 max-w-[260px] leading-relaxed">
                Click **"Run AI Review"** at the top right to analyze the diff changes.
              </p>
            </div>
          ) : (
            <div className="p-5 space-y-6">
              {/* Quality Metric Block */}
              <div className="grid grid-cols-3 gap-3">
                <div className={`col-span-2 border rounded-xl p-4 flex flex-col justify-between ${getScoreColor(reviewResult.qualityScore)}`}>
                  <span className="text-3xs uppercase font-bold tracking-wider opacity-80">Quality Score</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-3xl font-black">{reviewResult.qualityScore}</span>
                    <span className="text-xs opacity-75">/100</span>
                  </div>
                </div>

                <div className="bg-zinc-900/60 border border-brand-border-dark rounded-xl p-4 flex flex-col justify-between text-center items-center">
                  <span className="text-3xs uppercase font-bold tracking-wider text-zinc-500">Findings</span>
                  <span className="text-2xl font-black text-white mt-1">
                    {reviewResult.reviews?.length || 0}
                  </span>
                </div>
              </div>

              {/* Publish Comments to GitHub */}
              {publishSuccess ? (
                <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-3.5 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Comments successfully posted to GitHub Pull Request!</span>
                </div>
              ) : (
                <button
                  onClick={publishToGitHub}
                  disabled={publishingReview}
                  className="w-full flex items-center justify-center gap-2 text-xs font-semibold bg-zinc-950 border border-brand-border-dark hover:border-zinc-800 text-white py-2.5 rounded-xl transition cursor-pointer"
                >
                  {publishingReview ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Publishing Comments...
                    </>
                  ) : (
                    <>
                      <Github className="w-3.5 h-3.5 text-zinc-400" />
                      Post Review Comments to GitHub
                    </>
                  )}
                </button>
              )}

              {/* Summary Block */}
              <div className="bg-zinc-900/40 border border-brand-border-dark rounded-xl p-4 space-y-2">
                <h4 className="text-xs font-bold text-white flex items-center gap-1.5 uppercase tracking-wider text-zinc-400">
                  <Gauge className="w-4 h-4 text-brand-secondary" />
                  Review Summary
                </h4>
                <div className="text-xs text-zinc-400 leading-relaxed prose prose-invert font-normal">
                  {/* Clean formatting for newlines in summary text */}
                  {reviewResult.summary.split('\n').map((line, idx) => {
                    if (line.startsWith('###')) {
                      return <h5 key={idx} className="font-bold text-zinc-200 mt-3 mb-1">{line.replace('###', '')}</h5>;
                    }
                    if (line.startsWith('*')) {
                      return <li key={idx} className="ml-3 list-disc mt-1">{line.replace('*', '').trim()}</li>;
                    }
                    return <p key={idx} className="mt-1.5">{line}</p>;
                  })}
                </div>
              </div>

              {/* Findings Panel */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                  Detailed Findings
                </h4>

                <div className="space-y-2.5">
                  {reviewResult.reviews.map((finding, idx) => {
                    const sev = getSeverityStyle(finding.severity);
                    const isOpen = activeReviewId === idx;
                    
                    return (
                      <div 
                        key={idx}
                        className={`bg-zinc-900/50 border rounded-xl overflow-hidden transition ${
                          isOpen ? 'border-brand-primary/50' : 'border-brand-border-dark hover:border-zinc-800'
                        }`}
                      >
                        {/* Finding Header */}
                        <div 
                          onClick={() => setActiveReviewId(isOpen ? null : idx)}
                          className="p-3.5 flex justify-between items-start gap-3 cursor-pointer hover:bg-zinc-900/80"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-3xs px-2 py-0.5 rounded-full border font-semibold flex items-center gap-1 ${sev.bg}`}>
                                {sev.icon}
                                {finding.severity}
                              </span>
                              <span 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  jumpToLine(finding.line);
                                }}
                                className="text-3xs font-mono text-zinc-500 hover:text-brand-secondary cursor-pointer hover:underline"
                              >
                                line {finding.line}
                              </span>
                            </div>
                            <h5 className="text-xs font-bold text-white truncate leading-snug">{finding.title}</h5>
                            <span className="text-3xs font-mono text-zinc-500 block truncate">{finding.file}</span>
                          </div>
                          
                          <button className="text-zinc-600 hover:text-zinc-400">
                            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>
                        </div>

                        {/* Finding Expanded Detail */}
                        {isOpen && (
                          <div className="px-4 pb-4 border-t border-brand-border-dark/65 bg-zinc-950/30 space-y-3.5 pt-3">
                            <div className="space-y-1">
                              <span className="text-3xs uppercase font-bold text-zinc-500 font-mono">Description</span>
                              <p className="text-xs text-zinc-400 leading-relaxed font-normal">{finding.description}</p>
                            </div>

                            {finding.suggestedFix && (
                              <div className="space-y-1">
                                <span className="text-3xs uppercase font-bold text-zinc-500 font-mono">Suggested Fix</span>
                                <div className="text-xs text-zinc-300 bg-zinc-900/60 p-2.5 rounded-lg border border-brand-border-dark/60 font-normal leading-relaxed">
                                  {finding.suggestedFix}
                                </div>
                              </div>
                            )}

                            {finding.exampleCode && (
                              <div className="space-y-1">
                                <span className="text-3xs uppercase font-bold text-zinc-500 font-mono">Example Fix</span>
                                <pre className="text-2xs font-mono text-zinc-400 bg-zinc-950 p-2.5 rounded-lg border border-brand-border-dark/80 overflow-x-auto">
                                  <code>{finding.exampleCode}</code>
                                </pre>
                              </div>
                            )}

                            <button
                              onClick={() => jumpToLine(finding.line)}
                              className="w-full text-center text-3xs font-bold text-brand-secondary bg-brand-secondary/5 hover:bg-brand-secondary/15 border border-brand-secondary/15 py-1.5 rounded-lg transition"
                            >
                              Highlight Line in Editor
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </aside>

      </div>
    </div>
  );
}
