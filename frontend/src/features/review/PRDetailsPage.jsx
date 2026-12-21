import React, { useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import Editor from '@monaco-editor/react';
import { 
  ArrowLeft, 
  Cpu, 
  ShieldAlert, 
  CheckCircle2, 
  AlertTriangle, 
  Info,
  ChevronDown,
  ChevronUp,
  FileCode,
  Gauge,
  Github,
  Play
} from 'lucide-react';
import { useToast } from '../../components/ui/toast.jsx';
import api from '../../services/api.js';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../../components/ui/card.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Skeleton } from '../../components/ui/skeleton.jsx';
import { LoadingSpinner } from '../../components/ui/loading-spinner.jsx';
import { ErrorState } from '../../components/ui/error-state.jsx';

/**
 * Interactive Code Review Details Page.
 * Loads PR raw diff and runs AI analysis using Gemini.
 */
export default function PRDetailsPage() {
  const { owner, repo, number } = useParams();
  const navigate = useNavigate();
  const editorRef = useRef(null);
  const { addToast } = useToast();
  const [activeFindingId, setActiveFindingId] = useState(null);

  // Fetch pull request diff text
  const { 
    data: diff = '', 
    isLoading: loadingDiff, 
    isError: diffError,
    refetch: refetchDiff
  } = useQuery({
    queryKey: ['diff', owner, repo, number],
    queryFn: async () => {
      const res = await api.get(`/api/github/repos/${owner}/${repo}/pulls/${number}/diff`);
      return res.data?.diff || '';
    },
    enabled: !!owner && !!repo && !!number
  });

  // Fetch existing review if already saved in DB
  const { data: savedReview = null } = useQuery({
    queryKey: ['savedReview', owner, repo, number],
    queryFn: async () => {
      const res = await api.get('/api/reviews/history');
      const logs = res.data?.history || [];
      return logs.find(log => log.owner === owner && log.repo === repo && log.pullNumber === parseInt(number, 10)) || null;
    }
  });

  const [reviewResult, setReviewResult] = useState(null);

  // Fallback to saved review if available
  React.useEffect(() => {
    if (savedReview && !reviewResult) {
      setReviewResult(savedReview);
    }
  }, [savedReview, reviewResult]);

  const [reviewLoading, setReviewLoading] = useState(false);

  // Mutation: Trigger AI Review
  const runReviewMutation = useMutation({
    mutationFn: async () => {
      setReviewLoading(true);
      const res = await api.post(`/api/reviews/repos/${owner}/${repo}/pulls/${number}`, { diff });
      return res.data;
    },
    onSuccess: (data) => {
      setReviewLoading(false);
      setReviewResult(data);
      addToast('AI Code Review completed successfully!', 'success');
    },
    onError: (err) => {
      setReviewLoading(false);
      addToast(err.response?.data?.error || 'Failed to complete AI review.', 'error');
    },
    onSettled: () => {
      setReviewLoading(false);
    }
  });

  // Mutation: Publish comments back to GitHub
  const publishMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/api/reviews/repos/${owner}/${repo}/pulls/${number}/publish`, { reviewResult });
    },
    onSuccess: () => {
      addToast('Review comments published directly to GitHub PR!', 'success');
    },
    onError: (err) => {
      addToast(err.response?.data?.error || 'Failed to publish review comments.', 'error');
    }
  });

  const handleEditorDidMount = (editor) => {
    editorRef.current = editor;
  };

  const jumpToLine = (lineNumber) => {
    if (!editorRef.current) return;
    editorRef.current.revealLineInCenter(lineNumber);
    editorRef.current.setPosition({ lineNumber, column: 1 });
    editorRef.current.focus();
  };

  const getSeverityStyle = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
        return {
          variant: 'danger',
          icon: <ShieldAlert className="h-3 w-3 mr-1" />
        };
      case 'warning':
        return {
          variant: 'warning',
          icon: <AlertTriangle className="h-3 w-3 mr-1" />
        };
      default:
        return {
          variant: 'outline',
          icon: <Info className="h-3 w-3 mr-1" />
        };
    }
  };

  if (loadingDiff) {
    return (
      <div className="h-[75vh] flex flex-col items-center justify-center gap-3">
        <LoadingSpinner size="lg" />
        <span className="text-xs text-muted-foreground animate-pulse select-none">Fetching PR Diff changes...</span>
      </div>
    );
  }

  if (diffError) {
    return (
      <div className="h-[70vh] flex items-center justify-center">
        <ErrorState
          title="Failed to load PR details"
          description="We encountered an issue downloading the pull request details diff from GitHub."
          onRetry={() => refetchDiff()}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-6rem)] -m-6 overflow-hidden">
      {/* Action Bar Header */}
      <div className="h-14 border-b border-border bg-card px-6 flex justify-between items-center shrink-0 select-none">
        <div className="flex items-center gap-4">
          <Link
            to={`/repos/${owner}/${repo}/pulls`}
            className="p-1.5 hover:bg-muted rounded-md border border-border transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h3 className="text-sm font-bold text-foreground">PR #{number} Review workspace</h3>
            <p className="text-[10px] text-muted-foreground font-mono">{owner}/{repo}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to={`/agent?repo=${encodeURIComponent(owner + '/' + repo)}&pr=${number}`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Investigate PR
          </Link>
          <Button
            onClick={() => runReviewMutation.mutate()}
            loading={runReviewMutation.isPending}
            className="cursor-pointer font-semibold gap-1.5"
            size="sm"
          >
            <Cpu className="h-4 w-4" />
            Run AI Review
          </Button>
        </div>
      </div>

      {/* Main Workspace Split Grid */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Viewport: Monaco Diff viewer */}
        <section className="flex-1 flex flex-col border-r border-border bg-[#1e1e1e] relative min-w-0">
          <div className="h-9 px-4 border-b border-border flex items-center justify-between text-[10px] text-muted-foreground font-mono bg-card select-none">
            <span className="flex items-center gap-1.5">
              <FileCode className="h-4 w-4 text-primary" />
              PR Unified Diff
            </span>
          </div>
          <div className="flex-1 overflow-hidden">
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
                fontSize: 12,
                lineNumbers: 'on',
                renderSideBySide: false,
                fontFamily: 'JetBrains Mono, Menlo, Monaco, monospace',
                wordWrap: 'on'
              }}
            />
          </div>
        </section>

        {/* Right Viewport: AI findings drawer panel */}
        <aside className="w-96 border-l border-border bg-card/45 backdrop-blur-md flex flex-col overflow-y-auto shrink-0 select-none">
          {(reviewLoading || runReviewMutation.isPending) ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-8">
              <div className="p-3 bg-primary/10 border border-primary/20 rounded-full mb-4 animate-pulse">
                <Cpu className="h-8 w-8 text-primary animate-spin" />
              </div>
              <h4 className="text-sm font-semibold text-foreground">Running AI Analysis...</h4>
              <p className="text-xs text-muted-foreground mt-2 max-w-[240px] leading-relaxed">
                Gemini is temporarily busy. Retrying...
              </p>
            </div>
          ) : !reviewResult ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-8">
              <div className="p-3 bg-primary/10 border border-primary/20 rounded-full mb-4">
                <Cpu className="h-8 w-8 text-primary animate-pulse" />
              </div>
              <h4 className="text-sm font-semibold text-foreground">Review Report Ready</h4>
              <p className="text-xs text-muted-foreground mt-2 max-w-[220px] leading-relaxed">
                Click **"Run AI Review"** at the top right to analyze PR code changes.
              </p>
            </div>
          ) : (
            <div className="p-5 space-y-6">
              {/* Metrics cards */}
              <div className="grid grid-cols-3 gap-3">
                <div className={`col-span-2 border rounded-xl p-4 flex flex-col justify-between ${
                  reviewResult.qualityScore >= 80 
                    ? 'border-green-500/20 bg-green-500/5 text-green-500' 
                    : reviewResult.qualityScore >= 60 
                      ? 'border-yellow-500/20 bg-yellow-500/5 text-yellow-500' 
                      : 'border-red-500/20 bg-red-500/5 text-red-500'
                }`}>
                  <span className="text-[10px] uppercase font-bold tracking-wider opacity-85">Quality Score</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-2xl font-black">{reviewResult.qualityScore}</span>
                    <span className="text-xs opacity-75">/100</span>
                  </div>
                </div>

                <div className="bg-muted/30 border border-border rounded-xl p-4 flex flex-col justify-between text-center items-center">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">Findings</span>
                  <span className="text-2xl font-black text-foreground mt-1">
                    {reviewResult.reviews?.length || 0}
                  </span>
                </div>
              </div>

              {/* Publish comments button */}
              {publishMutation.isSuccess ? (
                <div className="bg-green-500/10 border border-green-500/25 text-green-500 p-3.5 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Review posted successfully as ReviewerAI[bot]!</span>
                </div>
              ) : (
                <Button
                  onClick={() => publishMutation.mutate()}
                  loading={publishMutation.isPending}
                  variant="outline"
                  size="md"
                  className="w-full cursor-pointer gap-2 border-border"
                >
                  <Github className="h-4 w-4" />
                  Publish comments to GitHub
                </Button>
              )}

              {/* Summary details */}
              <div className="bg-muted/20 border border-border rounded-xl p-4 space-y-2.5">
                <h4 className="text-xs font-bold text-foreground flex items-center gap-1.5 uppercase tracking-wider">
                  <Gauge className="h-4 w-4 text-primary" />
                  Review Summary
                </h4>
                <div className="text-[11px] text-muted-foreground leading-relaxed space-y-2">
                  {reviewResult.summary.split('\n').map((line, idx) => {
                    if (line.startsWith('###')) {
                      return <h5 key={idx} className="font-bold text-foreground mt-3 mb-1">{line.replace('###', '')}</h5>;
                    }
                    if (line.startsWith('*')) {
                      return <li key={idx} className="ml-3 list-disc mt-1">{line.replace('*', '').trim()}</li>;
                    }
                    return <p key={idx} className="mt-1.5">{line}</p>;
                  })}
                </div>
              </div>

              {/* Findings Panel Cards */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  Detailed Findings
                </h4>
                <div className="space-y-2.5">
                  {(reviewResult.reviews || []).map((finding, idx) => {
                    const sev = getSeverityStyle(finding.severity);
                    const isOpen = activeFindingId === idx;

                    return (
                      <div
                        key={idx}
                        className={`bg-muted/10 border rounded-xl overflow-hidden transition-all duration-150 ${
                          isOpen ? 'border-primary' : 'border-border hover:bg-muted/20'
                        }`}
                      >
                        {/* Header trigger */}
                        <div
                          onClick={() => setActiveFindingId(isOpen ? null : idx)}
                          className="p-3.5 flex justify-between items-start gap-3 cursor-pointer"
                        >
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge variant={sev.variant}>
                                {sev.icon}
                                {finding.severity}
                              </Badge>
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  jumpToLine(finding.line);
                                }}
                                className="text-[10px] font-mono text-muted-foreground hover:text-primary hover:underline cursor-pointer"
                              >
                                line {finding.line}
                              </span>
                            </div>
                            <h5 className="text-xs font-bold text-foreground leading-snug truncate">{finding.title}</h5>
                            <span className="text-[10px] font-mono text-muted-foreground block truncate">{finding.file}</span>
                          </div>
                          <button className="text-muted-foreground">
                            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                        </div>

                        {/* Collapsible panel detail */}
                        {isOpen && (
                          <div className="px-4 pb-4 border-t border-border bg-card/60 pt-3 space-y-4">
                            <div className="space-y-1">
                              <span className="text-[9px] uppercase font-bold text-muted-foreground font-mono">Description</span>
                              <p className="text-xs text-muted-foreground leading-relaxed">{finding.description}</p>
                            </div>

                            {finding.suggestedFix && (
                              <div className="space-y-1">
                                <span className="text-[9px] uppercase font-bold text-muted-foreground font-mono">Suggested Fix</span>
                                <div className="text-xs text-foreground bg-muted/40 p-2.5 rounded-lg border border-border leading-relaxed">
                                  {finding.suggestedFix}
                                </div>
                              </div>
                            )}

                            {finding.exampleCode && (
                              <div className="space-y-1">
                                <span className="text-[9px] uppercase font-bold text-muted-foreground font-mono">Example code</span>
                                <pre className="text-[11px] font-mono text-muted-foreground bg-slate-950 p-2.5 rounded-lg border border-border overflow-x-auto">
                                  <code>{finding.exampleCode}</code>
                                </pre>
                              </div>
                            )}

                            <Button
                              onClick={() => jumpToLine(finding.line)}
                              variant="outline"
                              size="sm"
                              className="w-full text-[10px]"
                            >
                              Highlight line in editor
                            </Button>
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
