import React from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { 
  GitPullRequest, 
  Calendar, 
  User, 
  ArrowRight,
  ExternalLink,
  ChevronLeft
} from 'lucide-react';
import api from '../../services/api.js';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card.jsx';
import { Skeleton } from '../../components/ui/skeleton.jsx';
import { ErrorState } from '../../components/ui/error-state.jsx';
import { EmptyState } from '../../components/ui/empty-state.jsx';

/**
 * Pull Requests List view.
 */
export default function PRListPage() {
  const { owner, repo } = useParams();
  const navigate = useNavigate();

  // Query active Pull Requests from backend
  const {
    data: pulls = [],
    isLoading,
    isError,
    refetch
  } = useQuery({
    queryKey: ['pulls', owner, repo],
    queryFn: async () => {
      const res = await api.get(`/api/github/repos/${owner}/${repo}/pulls`);
      return res.data?.pulls || [];
    },
    enabled: !!owner && !!repo
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="h-[60vh] flex items-center justify-center">
        <ErrorState
          title="Failed to fetch Pull Requests"
          description={`Failed to load Pull Requests for ${owner}/${repo}. Check connection parameters.`}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Return Link & Header */}
      <div className="flex flex-col gap-2">
        <Link 
          to="/repos" 
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Back to Repositories
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{repo}</h2>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">{owner}/{repo}</p>
          </div>
          <a
            href={`https://github.com/${owner}/${repo}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            Open on GitHub
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Pull Requests list wrapper */}
      <Card>
        <CardHeader className="pb-3 border-b border-border mb-4">
          <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2 select-none">
            <GitPullRequest className="h-4 w-4 text-primary" />
            Active Pull Requests ({pulls.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {pulls.length === 0 ? (
            <EmptyState
              title="No open Pull Requests"
              description="Create a Pull Request inside this repository on GitHub to trigger AI code reviews."
              icon={<GitPullRequest className="h-10 w-10 text-muted-foreground" />}
            />
          ) : (
            <div className="space-y-3">
              {pulls.map((pr) => (
                <div
                  key={pr.id}
                  className="bg-card border border-border p-4 rounded-xl flex items-center justify-between hover:border-primary/40 transition-all duration-150 group"
                >
                  <div className="space-y-2 max-w-[80%]">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                        {pr.title}
                      </span>
                      <span className="text-xs font-mono text-muted-foreground">#{pr.number}</span>
                    </div>

                    <div className="flex flex-wrap gap-y-1 gap-x-4 text-xs text-muted-foreground font-mono">
                      <span className="flex items-center gap-1.5">
                        <img 
                          src={pr.user.avatar_url} 
                          alt={pr.user.login} 
                          className="h-4 w-4 rounded-full border border-border" 
                        />
                        {pr.user.login}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(pr.created_at).toLocaleDateString()}
                      </span>
                      <span>
                        branch: <strong className="text-primary font-medium">{pr.head.ref}</strong> → <strong className="text-muted-foreground font-medium">{pr.base.ref}</strong>
                      </span>
                    </div>
                  </div>

                  <Button
                    onClick={() => navigate(`/repos/${owner}/${repo}/pulls/${pr.number}`)}
                    className="cursor-pointer gap-1.5"
                  >
                    Review PR
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
