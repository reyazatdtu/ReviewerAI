import React from 'react';
import { motion } from 'framer-motion';
import { 
  Sparkles, 
  ArrowRight, 
  Github, 
  Cpu, 
  GitBranch, 
  Terminal, 
  ShieldCheck, 
  Zap 
} from 'lucide-react';
import { Button } from '../../components/ui/button.jsx';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/card.jsx';

/**
 * High-fidelity SaaS Landing Page.
 */
export default function LandingPage() {
  const handleLogin = () => {
    const apiBaseUrl = import.meta.env.VITE_API_URL || '';
    window.location.href = `${apiBaseUrl}/api/auth/github`;
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.15
      }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1 }
  };

  const steps = [
    {
      step: '01',
      title: 'GitHub App Connect',
      desc: 'Link repository access instantly using secure OAuth-based JWT authentication.',
      icon: <Github className="h-6 w-6 text-cyan-400" />
    },
    {
      step: '02',
      title: 'Real-time Diff Pulls',
      desc: 'Browse through active Pull Requests and load modified code splits on demand.',
      icon: <GitBranch className="h-6 w-6 text-violet-400" />
    },
    {
      step: '03',
      title: 'Automated AI Review',
      desc: 'Gemini AI scans changed lines, flagging style, security, and runtime bottlenecks.',
      icon: <Cpu className="h-6 w-6 text-emerald-400" />
    }
  ];

  const features = [
    {
      title: 'Security Auditing',
      description: 'Finds vulnerability leaks, exposed api tokens, and vulnerable dependencies.',
      icon: <ShieldCheck className="h-6 w-6 text-red-400" />
    },
    {
      title: 'Performance Profiling',
      description: 'Identifies nested loops, resource leaks, and optimizes query loops.',
      icon: <Zap className="h-6 w-6 text-yellow-400" />
    },
    {
      title: 'Style Uniformity',
      description: 'Flags inconsistency naming conventions, missing docstrings, and syntax formats.',
      icon: <Terminal className="h-6 w-6 text-cyan-400" />
    }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Background radial highlights */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-600/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header navbar */}
      <header className="border-b border-slate-900 bg-slate-950/70 backdrop-blur-md sticky top-0 px-6 py-4 flex justify-between items-center z-40 select-none">
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-violet-600 text-white shadow-md">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white m-0">ReviewerAI</h1>
            <p className="text-[10px] text-muted-foreground leading-none">AI Code Assistant</p>
          </div>
        </div>
        <div>
          <Button onClick={handleLogin} variant="outline" size="sm" className="cursor-pointer gap-2 border-slate-800 hover:bg-slate-900">
            <Github className="h-4 w-4" />
            Sign In
          </Button>
        </div>
      </header>

      {/* Main viewport content */}
      <main className="flex-1 flex flex-col justify-center max-w-6xl mx-auto px-6 py-16 z-10 w-full">
        {/* Hero Segment */}
        <motion.div 
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="text-center space-y-6 max-w-3xl mx-auto"
        >
          <motion.span 
            variants={itemVariants}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full bg-primary/10 text-primary border border-primary/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Intelligent Pull Request Automation
          </motion.span>
          <motion.h2 
            variants={itemVariants}
            className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-tight"
          >
            Automated Code Reviews <br />
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-violet-500">
              Powered by Gemini AI
            </span>
          </motion.h2>
          <motion.p 
            variants={itemVariants}
            className="text-slate-400 max-w-xl mx-auto text-base sm:text-lg font-medium"
          >
            Submit pull requests and get inline reviews on style, security leaks, and performance optimization in seconds.
          </motion.p>

          <motion.div variants={itemVariants} className="pt-4 flex flex-wrap gap-3 justify-center">
            <a href="/agent" className="inline-flex items-center rounded-lg border border-cyan-700 px-5 py-2 text-sm font-semibold text-cyan-200 hover:bg-cyan-900/30">
              Try ReviewerAI 2.0 <ArrowRight className="ml-2 h-4 w-4" />
            </a>
            <Button
              onClick={handleLogin}
              size="lg"
              className="group cursor-pointer gap-2.5 font-semibold bg-linear-to-r from-cyan-500 to-violet-600 hover:from-cyan-600 hover:to-violet-700 text-white shadow-lg shadow-primary/20 border-0"
            >
              <Github className="h-5 w-5" />
              Sign In with GitHub
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Button>
          </motion.div>
        </motion.div>

        {/* Steps section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-20">
          {steps.map((st) => (
            <Card key={st.step} className="bg-slate-900/40 border-slate-900/80 hover:border-slate-800 transition-colors">
              <CardHeader className="flex flex-row justify-between items-start space-y-0 pb-4">
                <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-900">
                  {st.icon}
                </div>
                <span className="text-2xl font-black text-slate-800">{st.step}</span>
              </CardHeader>
              <CardContent>
                <CardTitle className="text-base text-slate-200 mb-2 font-semibold">{st.title}</CardTitle>
                <CardDescription className="text-slate-400 text-xs leading-relaxed">{st.desc}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Advanced details section */}
        <div className="mt-20 border-t border-slate-900 pt-16">
          <h3 className="text-2xl font-bold text-center text-slate-200 mb-12 select-none">
            Detailed Review Telemetry
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {features.map((feat) => (
              <div key={feat.title} className="flex gap-4 p-5 rounded-xl bg-slate-900/20 border border-slate-900/50 hover:bg-slate-900/30 transition-all">
                <div className="shrink-0 p-2.5 rounded-lg bg-slate-950 border border-slate-900/80 h-11 w-11 flex items-center justify-center">
                  {feat.icon}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-300 mb-1">{feat.title}</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{feat.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/20 py-6 px-6 text-center text-xs text-muted-foreground z-10 select-none">
        ReviewerAI • Built with React 19, Tailwind v4, Node.js, and Google Gemini
      </footer>
    </div>
  );
}
