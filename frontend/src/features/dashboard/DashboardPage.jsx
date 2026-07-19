import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { 
  Cpu, 
  GitFork, 
  GitPullRequest, 
  Sparkles, 
  Clock, 
  ArrowRight,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import api from '../../services/api.js';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '../../components/ui/card.jsx';
import { Skeleton } from '../../components/ui/skeleton.jsx';
import { Badge } from '../../components/ui/badge.jsx';
import { Button } from '../../components/ui/button.jsx';

/**
 * Main User Dashboard Page.
 */
export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Query review statistics
  const { data: stats = { totalReviews: 0, averageScore: 0 }, isLoading: loadingStats } = useQuery({
    queryKey: ['reviewStats'],
    queryFn: async () => {
      const res = await api.get('/api/reviews/stats');
      return res.data || { totalReviews: 0, averageScore: 0 };
    }
  });

  // Query recent reviews history logs
  const { data: historyData = { history: [] }, isLoading: loadingHistory } = useQuery({
    queryKey: ['reviewHistory'],
    queryFn: async () => {
      const res = await api.get('/api/reviews/history');
      return res.data || { history: [] };
    }
  });

  // Query connected repositories for quick counts
  const { data: repositories = [], isLoading: loadingRepos } = useQuery({
    queryKey: ['reposCount'],
    queryFn: async () => {
      const res = await api.get('/api/github/repos');
      return res.data?.repositories || [];
    }
  });

  const recentReviews = historyData.history || [];

  return (
    <div className="space-y-8 select-none">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-linear-to-r from-primary/10 via-violet-600/5 to-transparent p-6 rounded-2xl border border-primary/20">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Welcome back, {user?.name || user?.login}
            <Sparkles className="h-5 w-5 text-primary animate-pulse" />
          </h2>
          <p className="text-xs text-muted-foreground">
            ReviewerAI is actively watching your repository pull requests for automated AI reviews.
          </p>
        </div>
        <Button onClick={() => navigate('/repos')} size="md" className="cursor-pointer gap-1.5">
          Browse Repositories
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Metrics Cards Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total PRs Reviewed */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Total Reviewed
            </CardTitle>
            <GitPullRequest className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {loadingStats ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold text-foreground">{stats.totalReviews}</div>
            )}
            <p className="text-[10px] text-muted-foreground mt-1">PR reviews triggered</p>
          </CardContent>
        </Card>

        {/* Average AI Quality Score */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Average AI Score
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            {loadingStats ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold text-foreground">{stats.averageScore}/100</div>
            )}
            <p className="text-[10px] text-muted-foreground mt-1">Code Quality aggregate</p>
          </CardContent>
        </Card>

        {/* Connected Repositories */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Repositories
            </CardTitle>
            <GitFork className="h-4 w-4 text-cyan-400" />
          </CardHeader>
          <CardContent>
            {loadingRepos ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold text-foreground">{repositories.length}</div>
            )}
            <p className="text-[10px] text-muted-foreground mt-1">Authorized repos</p>
          </CardContent>
        </Card>

        {/* Active repositories */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Integrations status
            </CardTitle>
            <GitFork className="h-4 w-4 text-violet-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">Active</div>
            <p className="text-[10px] text-muted-foreground mt-1">Webhooks listening</p>
          </CardContent>
        </Card>
      </div>

      {/* Recent activity timeline log feed */}
      <div className="grid gap-6 md:grid-cols-12">
        <Card className="md:col-span-8">
          <CardHeader className="border-b border-border pb-4 mb-4">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Recent AI Code Reviews
            </CardTitle>
            <CardDescription className="text-2xs">Latest repository reviews processed by Google Gemini.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingHistory ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : recentReviews.length === 0 ? (
              <div className="text-center py-10 bg-muted/10 border border-dashed border-border rounded-xl">
                <p className="text-xs text-muted-foreground">No review history logs found.</p>
                <Button variant="outline" size="sm" onClick={() => navigate('/repos')} className="mt-4 cursor-pointer">
                  Go to Repositories
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border space-y-3">
                {recentReviews.map((rev) => (
                  <div
                    key={rev._id}
                    className="pt-3 first:pt-0 flex items-center justify-between hover:bg-muted/10 p-2 rounded-lg transition-colors cursor-pointer"
                    onClick={() => navigate(`/repos/${rev.owner}/${rev.repo}/pulls/${rev.pullNumber}`)}
                  >
                    <div className="space-y-1 max-w-[75%]">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-foreground">{rev.repo}</span>
                        <span className="text-[10px] text-muted-foreground font-mono">PR #{rev.pullNumber}</span>
                      </div>
                      <p className="text-[10px] text-muted-foreground font-mono truncate">{rev.owner}/{rev.repo}</p>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">{rev.summary}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <Badge variant={rev.qualityScore >= 80 ? 'success' : rev.qualityScore >= 60 ? 'warning' : 'danger'}>
                        Score: {rev.qualityScore}
                      </Badge>
                      <span className="text-[9px] text-muted-foreground">
                        {new Date(rev.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Tips Side Card */}
        <Card className="md:col-span-4 h-fit">
          <CardHeader>
            <CardTitle className="text-sm font-bold flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-cyan-400" />
              Quick Action tips
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs text-muted-foreground leading-relaxed">
            <div className="p-3 bg-muted/30 border border-border rounded-lg">
              <h4 className="font-semibold text-foreground mb-1">Inline commenting</h4>
              <p className="text-[11px]">When reviewing a PR inside the dashboard, clicking "Publish Review" submits findings directly as inline comments on the GitHub PR.</p>
            </div>
            <div className="p-3 bg-muted/30 border border-border rounded-lg">
              <h4 className="font-semibold text-foreground mb-1">Webhook reviews</h4>
              <p className="text-[11px]">Any new pull request created inside your connected repositories automatically triggers a background review comment run.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
