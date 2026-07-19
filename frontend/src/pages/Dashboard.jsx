import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { 
  GitPullRequest, 
  BookOpen, 
  ExternalLink, 
  FolderGit2, 
  Cpu, 
  LogOut, 
  Loader2, 
  Settings, 
  PlusCircle, 
  Calendar,
  User,
  ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [installations, setInstallations] = useState([]);
  const [selectedInst, setSelectedInst] = useState(null);
  const [repos, setRepos] = useState([]);
  const [selectedRepo, setSelectedRepo] = useState(null);
  const [pulls, setPulls] = useState([]);
  const [loadingInst, setLoadingInst] = useState(true);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [loadingPulls, setLoadingPulls] = useState(false);
  const [error, setError] = useState(null);

  // Load installations on mount
  useEffect(() => {
    axios.get('/api/github/installations')
      .then(res => {
        const instList = res.data.installations || [];
        setInstallations(instList);
        if (instList.length > 0) {
          setSelectedInst(instList[0]);
        }
        setLoadingInst(false);
      })
      .catch(err => {
        console.error('Failed to load installations:', err);
        setError('Failed to fetch GitHub App installations. Check your backend configuration.');
        setLoadingInst(false);
      });
  }, []);

  // Load repositories when selected installation changes
  useEffect(() => {
    if (!selectedInst) return;
    setLoadingRepos(true);
    axios.get(`/api/github/installations/${selectedInst.id}/repos`)
      .then(res => {
        setRepos(res.data.repositories || []);
        setLoadingRepos(false);
        // Clear previously selected repo/pulls
        setSelectedRepo(null);
        setPulls([]);
      })
      .catch(err => {
        console.error('Failed to load repos:', err);
        setError('Failed to load repositories for the selected installation.');
        setLoadingRepos(false);
      });
  }, [selectedInst]);

  // Load Pull Requests when selected repository changes
  useEffect(() => {
    if (!selectedRepo) return;
    setLoadingPulls(true);
    const { owner, name } = selectedRepo;
    axios.get(`/api/github/repos/${owner.login}/${name}/pulls`)
      .then(res => {
        setPulls(res.data.pulls || []);
        setLoadingPulls(false);
      })
      .catch(err => {
        console.error('Failed to load pulls:', err);
        setError(`Failed to fetch Pull Requests for ${owner.login}/${name}`);
        setLoadingPulls(false);
      });
  }, [selectedRepo]);

  if (loadingInst) {
    return (
      <div className="min-h-screen bg-brand-bg-dark text-white flex flex-col justify-center items-center">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin" />
        <p className="text-xs text-zinc-500 mt-4">Syncing with GitHub App installations...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg-dark text-zinc-200 flex flex-col">
      {/* Navbar */}
      <header className="border-b border-brand-border-dark bg-brand-card-dark/65 backdrop-blur-md px-6 py-4 flex justify-between items-center sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="bg-brand-primary/10 p-2 rounded-lg border border-brand-primary/20">
            <Cpu className="w-6 h-6 text-brand-primary" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white leading-none m-0">ReviewerAI</h1>
            <p className="text-2xs text-zinc-400 mt-1">AI-Powered Pull Request Reviews</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* User Profile */}
          <div className="flex items-center gap-2.5 bg-zinc-900/60 px-3 py-1.5 rounded-xl border border-brand-border-dark">
            <img src={user.avatarUrl} alt={user.name} className="w-6 h-6 rounded-full border border-zinc-700" />
            <span className="text-xs font-semibold text-zinc-200">{user.name}</span>
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-1.5 text-xs bg-zinc-950 hover:bg-zinc-900 border border-brand-border-dark text-zinc-400 hover:text-white px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </header>

      {/* Workspace Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden max-w-7xl w-full mx-auto p-6 gap-6">
        
        {/* Left Column: Installations & Repositories */}
        <aside className="lg:col-span-4 flex flex-col space-y-6">
          {/* Installations Panel */}
          <div className="bg-brand-card-dark border border-brand-border-dark rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Installations</h3>
              <a 
                href="https://github.com/apps" 
                target="_blank" 
                rel="noreferrer"
                className="flex items-center gap-1 text-2xs text-brand-primary hover:underline"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Install App
              </a>
            </div>

            {installations.length === 0 ? (
              <div className="text-center py-4 bg-zinc-900/50 rounded-lg border border-brand-border-dark/50">
                <p className="text-2xs text-zinc-500">No installations connected.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {installations.map(inst => (
                  <button
                    key={inst.id}
                    onClick={() => setSelectedInst(inst)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition cursor-pointer ${
                      selectedInst?.id === inst.id
                        ? 'bg-brand-primary/10 border-brand-primary/45 text-white'
                        : 'bg-zinc-900/40 border-brand-border-dark hover:bg-zinc-900/80 text-zinc-300'
                    }`}
                  >
                    <img 
                      src={inst.account.avatar_url} 
                      alt={inst.account.login} 
                      className="w-7 h-7 rounded-lg" 
                    />
                    <div>
                      <div className="text-xs font-semibold text-white leading-snug">{inst.account.login}</div>
                      <div className="text-3xs text-zinc-500">ID: {inst.id} • {inst.account.type}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Repositories Panel */}
          <div className="bg-brand-card-dark border border-brand-border-dark rounded-xl p-5 flex-1 flex flex-col min-h-[350px]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-4">Repositories</h3>
            
            {loadingRepos ? (
              <div className="flex-1 flex justify-center items-center">
                <Loader2 className="w-6 h-6 text-brand-primary animate-spin" />
              </div>
            ) : repos.length === 0 ? (
              <div className="flex-1 flex flex-col justify-center items-center text-center p-4">
                <FolderGit2 className="w-8 h-8 text-zinc-600 mb-2" />
                <p className="text-xs font-medium text-zinc-400">No repositories synced</p>
                <p className="text-3xs text-zinc-500 mt-1">Configure your GitHub App to give repository access permissions.</p>
              </div>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-[450px] flex-1 pr-1">
                {repos.map(repo => (
                  <button
                    key={repo.id}
                    onClick={() => setSelectedRepo(repo)}
                    className={`w-full flex flex-col p-3 rounded-lg border text-left transition cursor-pointer ${
                      selectedRepo?.id === repo.id
                        ? 'bg-brand-primary/15 border-brand-primary/50 text-white'
                        : 'bg-zinc-900/40 border-brand-border-dark hover:bg-zinc-900/80 text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-semibold text-white truncate max-w-[80%]">{repo.name}</span>
                      {repo.private && (
                        <span className="text-3xs bg-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded border border-zinc-700">Private</span>
                      )}
                    </div>
                    {repo.description && (
                      <p className="text-3xs text-zinc-400 mt-1 line-clamp-1">{repo.description}</p>
                    )}
                    <span className="text-3xs text-zinc-500 mt-2 font-mono">{repo.full_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right Column: Pull Requests List */}
        <main className="lg:col-span-8 flex flex-col bg-brand-card-dark border border-brand-border-dark rounded-xl p-6 min-h-[500px]">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-lg text-xs mb-6">
              {error}
            </div>
          )}

          {!selectedRepo ? (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-8">
              <FolderGit2 className="w-12 h-12 text-zinc-600 mb-3" />
              <h3 className="text-sm font-semibold text-zinc-300">Select a Repository</h3>
              <p className="text-xs text-zinc-500 mt-1.5 max-w-sm">
                Choose a repository from the left panel to list and review active Pull Requests.
              </p>
            </div>
          ) : (
            <div className="flex flex-col flex-1">
              {/* Repo Header */}
              <div className="pb-4 border-b border-brand-border-dark mb-6 flex justify-between items-start">
                <div>
                  <h2 className="text-lg font-bold text-white">{selectedRepo.name}</h2>
                  <p className="text-xs text-zinc-400 font-mono mt-0.5">{selectedRepo.full_name}</p>
                </div>
                <a
                  href={selectedRepo.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-2xs text-brand-secondary bg-brand-secondary/5 hover:bg-brand-secondary/10 border border-brand-secondary/20 px-2.5 py-1 rounded-md transition"
                >
                  View on GitHub
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Pull Requests List */}
              <div className="flex-1 flex flex-col">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-3 flex items-center gap-2">
                  <GitPullRequest className="w-4 h-4 text-brand-primary" />
                  Active Pull Requests ({pulls.length})
                </h3>

                {loadingPulls ? (
                  <div className="flex-1 flex justify-center items-center">
                    <Loader2 className="w-8 h-8 text-brand-primary animate-spin" />
                  </div>
                ) : pulls.length === 0 ? (
                  <div className="flex-1 flex flex-col justify-center items-center text-center p-8 bg-zinc-900/20 rounded-xl border border-dashed border-brand-border-dark">
                    <GitPullRequest className="w-10 h-10 text-zinc-700 mb-2" />
                    <p className="text-xs font-semibold text-zinc-400">No Open Pull Requests</p>
                    <p className="text-3xs text-zinc-500 mt-1 max-w-xs">
                      Create a pull request in this repository on GitHub to trigger reviews.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 overflow-y-auto max-h-[500px]">
                    {pulls.map(pr => (
                      <div
                        key={pr.id}
                        className="bg-zinc-900/40 border border-brand-border-dark p-4 rounded-xl flex items-center justify-between hover:border-brand-primary/30 transition group"
                      >
                        <div className="space-y-1.5 max-w-[80%]">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-white group-hover:text-brand-primary transition">
                              {pr.title}
                            </span>
                            <span className="text-3xs font-mono text-zinc-500">#{pr.number}</span>
                          </div>

                          <div className="flex flex-wrap gap-y-1 gap-x-4 text-3xs text-zinc-400 font-mono">
                            <span className="flex items-center gap-1">
                              <User className="w-3 h-3" />
                              {pr.user.login}
                            </span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {new Date(pr.created_at).toLocaleDateString()}
                            </span>
                            <span>
                              branch: <strong className="text-brand-secondary font-medium">{pr.head.ref}</strong> → <strong className="text-zinc-500 font-medium">{pr.base.ref}</strong>
                            </span>
                          </div>
                        </div>

                        <button
                          onClick={() => navigate(`/pr/${selectedRepo.owner.login}/${selectedRepo.name}/pr/${pr.number}`)}
                          className="flex items-center gap-1 text-2xs bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white px-3.5 py-2 rounded-lg border border-brand-primary/20 hover:border-brand-primary transition cursor-pointer font-medium"
                        >
                          Review PR
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

      </div>
    </div>
  );
}
