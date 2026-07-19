import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, Loader2 } from 'lucide-react';

export default function AuthCallback() {
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    const token = searchParams.get('token');
    const error = searchParams.get('error');

    if (token) {
      login(token);
      navigate('/dashboard');
    } else if (error) {
      setErrorMsg(decodeURIComponent(error));
    } else {
      setErrorMsg('No authentication payload found. Please try logging in again.');
    }
  }, [searchParams, login, navigate]);

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-brand-bg-dark text-white flex flex-col justify-center items-center px-6">
        <div className="max-w-md w-full bg-brand-card-dark border border-brand-border-dark p-8 rounded-2xl text-center space-y-6 shadow-2xl">
          <div className="mx-auto bg-red-500/10 border border-red-500/20 p-3 rounded-full w-14 h-14 flex items-center justify-center">
            <ShieldAlert className="w-8 h-8 text-red-500" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Authentication Failed</h2>
            <p className="text-sm text-zinc-400 mt-2">{errorMsg}</p>
          </div>
          <button
            onClick={() => navigate('/')}
            className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-medium py-2.5 px-4 rounded-lg transition text-sm cursor-pointer"
          >
            Back to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-bg-dark text-white flex flex-col justify-center items-center">
      <div className="text-center space-y-4">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mx-auto" />
        <p className="text-sm text-zinc-400">Verifying session with GitHub...</p>
      </div>
    </div>
  );
}
