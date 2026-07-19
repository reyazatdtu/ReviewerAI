import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { 
  GitFork, 
  Search, 
  Lock, 
  Globe, 
  PlusCircle, 
  RefreshCw, 
  ArrowRight,
  FolderGit2
} from 'lucide-react';
import api from '../../services/api.js';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card.jsx';
import { Input } from '../../components/ui/input.jsx';
import { Skeleton } from '../../components/ui/skeleton.jsx';
import { ErrorState } from '../../components/ui/error-state.jsx';
import { EmptyState } from '../../components/ui/empty-state.jsx';

/**
 * Repositories Browser page.
 */
export default function ReposPage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch repositories directly via OAuth token endpoint
  const {
    data: repos = [],
    isLoading: loadingRepos,
    isError: reposError,
    error: reposErrorObj,
    refetch: refetchRepos
  } = useQuery({
    queryKey: ['repos'],
    queryFn: async () => {
      const res = await api.get('/api/github/repos');
      return res.data?.repositories || [];
    }
  });

  const handleRetry = () => {
    refetchRepos();
  };

  // Filter repositories list by search query
  const filteredRepos = repos.filter(repo => 
    repo.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (repo.description || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loadingRepos) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (reposError) {
    const errorMessage = reposErrorObj?.response?.data?.error || reposErrorObj?.message || 'Failed to communicate with the backend server or GitHub API.';
    return (
      <div className="h-[60vh] flex items-center justify-center">
        <ErrorState 
          title="Failed to fetch repositories"
          description={errorMessage}
          onRetry={handleRetry}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Title Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground select-none">Connected Repositories</h2>
          <p className="text-xs text-muted-foreground select-none">Explore your GitHub repositories and inspect open pull requests.</p>
        </div>
        <a
          href="https://github.com/apps"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline"
        >
          <PlusCircle className="h-4 w-4" />
          Install GitHub App
        </a>
      </div>

      {/* Main Content Area */}
      <div className="space-y-4">
        {/* Search bar wrapper */}
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search repositories by name or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <Button variant="outline" size="md" onClick={() => refetchRepos()} className="cursor-pointer">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        {filteredRepos.length === 0 ? (
          <EmptyState
            title={searchQuery ? 'No matching repositories' : 'No repositories found'}
            description={
              searchQuery 
                ? `We couldn't find any repositories matching "${searchQuery}".` 
                : 'Grant repository permissions or verify your GitHub account access.'
            }
            icon={<FolderGit2 className="h-10 w-10 text-muted-foreground" />}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRepos.map((repo) => (
              <Card
                key={repo.id}
                onClick={() => navigate(`/repos/${repo.owner.login}/${repo.name}/pulls`)}
                className="hover:border-primary/50 transition-all duration-150 cursor-pointer flex flex-col justify-between group"
              >
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <GitFork className="h-4 w-4 text-primary shrink-0" />
                      <span className="text-sm font-semibold truncate group-hover:text-primary transition-colors">
                        {repo.name}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-muted border border-border">
                      {repo.private ? (
                        <>
                          <Lock className="h-2.5 w-2.5 text-yellow-500" />
                          <span>Private</span>
                        </>
                      ) : (
                        <>
                          <Globe className="h-2.5 w-2.5 text-green-500" />
                          <span>Public</span>
                        </>
                      )}
                    </span>
                  </div>
                  {repo.description && (
                    <CardDescription className="text-xs line-clamp-2 mt-2 leading-relaxed h-8">
                      {repo.description}
                    </CardDescription>
                  )}
                </CardHeader>
                <CardContent className="pt-2 border-t border-border flex items-center justify-between">
                  <div className="flex gap-4 text-[10px] text-muted-foreground font-mono">
                    {repo.language && (
                      <span>
                        lang: <strong className="text-foreground">{repo.language}</strong>
                      </span>
                    )}
                    <span>
                      branch: <strong className="text-foreground">{repo.default_branch}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-semibold text-primary group-hover:underline">
                    Inspect
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
