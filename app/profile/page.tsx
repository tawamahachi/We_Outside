'use client';

import Link from 'next/link';
import { ArrowLeft, Settings, MapPin, Zap, Wallet, TrendingUp, Brain, QrCode, Car, LogIn } from 'lucide-react';
import { useState, useEffect } from 'react';

export default function Profile() {
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    // Check local storage for user data
    const storedUser = localStorage.getItem('vibe_user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    }

    const handleMessage = (event: MessageEvent) => {
      // Validate origin is from AI Studio preview or localhost
      const origin = event.origin;
      if (!origin.endsWith('.run.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        setUser(event.data.user);
        localStorage.setItem('vibe_user', JSON.stringify(event.data.user));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleLogin = async () => {
    try {
      const response = await fetch('/api/auth/google/url');
      if (!response.ok) {
        throw new Error('Failed to get auth URL');
      }
      const { url } = await response.json();

      const authWindow = window.open(
        url,
        'oauth_popup',
        'width=600,height=700'
      );

      if (!authWindow) {
        alert('Please allow popups for this site to connect your account.');
      }
    } catch (error) {
      console.error('OAuth error:', error);
    }
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('vibe_user');
  };

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col max-w-md mx-auto bg-background-light dark:bg-background-dark overflow-hidden pb-24">
      {/* Header / Nav */}
      <div className="flex items-center justify-between px-4 pt-12 pb-4">
        <Link href="/" className="text-slate-900 dark:text-white flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors">
          <ArrowLeft className="size-6" />
        </Link>
        <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight tracking-tight flex-1 text-center">My Vibe Profile</h2>
        <button className="text-slate-900 dark:text-white flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors">
          <Settings className="size-6" />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-4 space-y-6">
        {/* Profile Section */}
        {user ? (
          <div className="flex flex-col items-center gap-4">
            <div className="relative">
              <div className="size-28 rounded-full bg-cover bg-center border-4 border-surface-dark shadow-xl" style={{backgroundImage: `url('${user.picture || 'https://lh3.googleusercontent.com/aida-public/AB6AXuBcmDUKL5Pmljj4Llpf6v0N3OG5PMpPsgZRV8KLmoylzJk-2jgJ1UKKRTz7ydHIkDXImSahLumkcThuK4jr9tXOz9kxDugOVv3DHdhCp45LZzTKiI3zUrFvpGDxelsF-ZfA6DQxDVYxn84zQA414iKnPLFqDiw1nUjyAMY4BnrtVylzb3tlm44h9MWXOSfLm3ivO0C4gAeKe0I8w-iUzgJfksJOen8pxVhsC2M1WWmgcKpjeim8BINj5dMKHSan7IGVJ4PK7ZStQ6bc'}')`}}>
              </div>
              <div className="absolute bottom-0 right-0 bg-primary text-background-dark p-1.5 rounded-full border-4 border-background-dark flex items-center justify-center">
                <span className="material-symbols-outlined text-sm font-bold" style={{fontSize: '16px'}}>verified</span>
              </div>
            </div>
            <div className="flex flex-col items-center text-center">
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{user.name || 'Tinashe M.'}</h1>
              <div className="flex items-center gap-2 mt-1">
                <MapPin className="text-primary size-4" />
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Harare, Zimbabwe</p>
              </div>
              <div className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-dark border border-primary/20 shadow-sm">
                <Zap className="text-primary size-4" />
                <span className="text-sm font-bold text-primary tracking-wide">LEVEL 5: LOCAL LEGEND</span>
              </div>
              <button onClick={handleLogout} className="mt-4 text-xs text-slate-500 hover:text-white transition-colors">Log Out</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 gap-6 bg-surface-dark rounded-2xl border border-white/5">
            <div className="size-20 rounded-full bg-primary/10 flex items-center justify-center">
              <LogIn className="size-10 text-primary" />
            </div>
            <div className="text-center px-6">
              <h2 className="text-xl font-bold text-white mb-2">Join Harare Vibe</h2>
              <p className="text-sm text-slate-400 mb-6">Sign in to track your budget, save your favorite spots, and earn rewards.</p>
              <button 
                onClick={handleLogin}
                className="w-full bg-white text-slate-900 font-bold py-3 px-6 rounded-xl flex items-center justify-center gap-3 hover:bg-slate-200 transition-colors"
              >
                <svg viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
                  <g transform="matrix(1, 0, 0, 1, 27.009001, -39.238998)">
                    <path fill="#4285F4" d="M -3.264 51.509 C -3.264 50.719 -3.334 49.969 -3.454 49.239 L -14.754 49.239 L -14.754 53.749 L -8.284 53.749 C -8.574 55.229 -9.424 56.479 -10.684 57.329 L -10.684 60.329 L -6.824 60.329 C -4.564 58.239 -3.264 55.159 -3.264 51.509 Z"/>
                    <path fill="#34A853" d="M -14.754 63.239 C -11.514 63.239 -8.804 62.159 -6.824 60.329 L -10.684 57.329 C -11.764 58.049 -13.134 58.489 -14.754 58.489 C -17.884 58.489 -20.534 56.379 -21.484 53.529 L -25.464 53.529 L -25.464 56.619 C -23.494 60.539 -19.444 63.239 -14.754 63.239 Z"/>
                    <path fill="#FBBC05" d="M -21.484 53.529 C -21.734 52.809 -21.864 52.039 -21.864 51.239 C -21.864 50.439 -21.724 49.669 -21.484 48.949 L -21.484 45.859 L -25.464 45.859 C -26.284 47.479 -26.754 49.299 -26.754 51.239 C -26.754 53.179 -26.284 54.999 -25.464 56.619 L -21.484 53.529 Z"/>
                    <path fill="#EA4335" d="M -14.754 43.989 C -12.984 43.989 -11.404 44.599 -10.154 45.789 L -6.734 42.369 C -8.804 40.429 -11.514 39.239 -14.754 39.239 C -19.444 39.239 -23.494 41.939 -25.464 45.859 L -21.484 48.949 C -20.534 46.099 -17.884 43.989 -14.754 43.989 Z"/>
                  </g>
                </svg>
                Continue with Google
              </button>
            </div>
          </div>
        )}

        {/* Financial Health Card */}
        <div className="rounded-2xl bg-surface-dark p-5 shadow-lg border border-white/5 relative overflow-hidden group">
          <div className="absolute top-0 right-0 -mt-8 -mr-8 w-32 h-32 bg-primary/10 rounded-full blur-2xl"></div>
          <div className="flex justify-between items-start mb-4 relative z-10">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-primary/20 text-primary">
                <Wallet className="size-5" />
              </div>
              <h3 className="text-base font-bold text-white">Financial Health</h3>
            </div>
            <button className="text-xs font-semibold text-primary bg-primary/10 px-3 py-1 rounded-full hover:bg-primary/20 transition-colors">
              View History
            </button>
          </div>
          <div className="mb-6 relative z-10">
            <p className="text-sm text-slate-400 mb-1">Total Saved This Month</p>
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-extrabold text-white tracking-tight">$145.00</span>
              <span className="text-sm font-bold text-primary bg-primary/10 px-2 py-0.5 rounded flex items-center gap-1">
                <TrendingUp className="size-3" />
                +12%
              </span>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div className="space-y-2 mb-6 relative z-10">
            <div className="flex justify-between text-sm font-medium">
              <span className="text-slate-300">Monthly Dining Goal</span>
              <span className="text-slate-300">$145 <span className="text-slate-500">of $180</span></span>
            </div>
            <div className="h-3 w-full bg-black/40 rounded-full overflow-hidden">
              <div className="h-full bg-primary w-[80%] rounded-full shadow-[0_0_10px_rgba(19,236,91,0.5)]"></div>
            </div>
            <p className="text-xs text-slate-500 mt-1">You&apos;re 80% towards your monthly budget limit.</p>
          </div>
          
          {/* Mini Stats Grid */}
          <div className="grid grid-cols-2 gap-3 relative z-10">
            <div className="bg-black/20 rounded-xl p-3 border border-white/5">
              <p className="text-xs text-slate-400 mb-1">Avg Meal Spend</p>
              <p className="text-lg font-bold text-white">$12.50</p>
            </div>
            <div className="bg-black/20 rounded-xl p-3 border border-white/5">
              <p className="text-xs text-slate-400 mb-1">Deals Used</p>
              <p className="text-lg font-bold text-white">8 <span className="text-xs font-normal text-slate-400">Coupons</span></p>
            </div>
          </div>
        </div>

        {/* Vibe Portfolio (Radar Chart) */}
        <div className="rounded-2xl bg-surface-dark p-6 border border-white/5">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-purple-500/20 text-purple-400">
                <Brain className="size-5" />
              </div>
              <h3 className="text-base font-bold text-white">Vibe Portfolio</h3>
            </div>
            <span className="text-xs text-slate-400">Based on last 30 visits</span>
          </div>
          
          {/* Radar Chart Implementation using SVG */}
          <div className="flex justify-center items-center py-4">
            <div className="relative w-[200px] h-[200px] mx-auto">
              <div className="absolute text-[10px] text-[#92c9a4] font-semibold text-center w-20" style={{top: '-20px', left: '60px'}}>Adventurous</div>
              <div className="absolute text-[10px] text-[#92c9a4] font-semibold text-center w-20" style={{top: '50px', right: '-50px'}}>Socialite</div>
              <div className="absolute text-[10px] text-[#92c9a4] font-semibold text-center w-20" style={{bottom: '-10px', right: '-20px'}}>Foodie</div>
              <div className="absolute text-[10px] text-[#92c9a4] font-semibold text-center w-20" style={{bottom: '-10px', left: '-20px'}}>Chill</div>
              <div className="absolute text-[10px] text-[#92c9a4] font-semibold text-center w-20" style={{top: '50px', left: '-50px'}}>Budget-Pro</div>
              <svg className="overflow-visible" height="200" viewBox="0 0 200 200" width="200">
                <g className="opacity-30">
                  <polygon fill="none" points="100,20 176,75 147,164 53,164 24,75" stroke="#92c9a4"></polygon>
                  <polygon fill="none" points="100,60 138,87.5 123.5,132 76.5,132 62,87.5" stroke="#92c9a4"></polygon>
                  <polygon fill="none" points="100,80 119,93.75 111.75,116 88.25,116 81,93.75" stroke="#92c9a4"></polygon>
                  <line stroke="#92c9a4" strokeDasharray="2,2" x1="100" x2="100" y1="100" y2="20"></line>
                  <line stroke="#92c9a4" strokeDasharray="2,2" x1="100" x2="176" y1="100" y2="75"></line>
                  <line stroke="#92c9a4" strokeDasharray="2,2" x1="100" x2="147" y1="100" y2="164"></line>
                  <line stroke="#92c9a4" strokeDasharray="2,2" x1="100" x2="53" y1="100" y2="164"></line>
                  <line stroke="#92c9a4" strokeDasharray="2,2" x1="100" x2="24" y1="100" y2="75"></line>
                </g>
                <polygon fill="rgba(19, 236, 91, 0.2)" stroke="#13ec5b" strokeWidth="2" points="100,30 150,83 135,148 65,148 30,77"></polygon>
                <circle cx="100" cy="30" fill="#13ec5b" r="3"></circle>
                <circle cx="150" cy="83" fill="#13ec5b" r="3"></circle>
                <circle cx="135" cy="148" fill="#13ec5b" r="3"></circle>
                <circle cx="65" cy="148" fill="#13ec5b" r="3"></circle>
                <circle cx="30" cy="77" fill="#13ec5b" r="3"></circle>
              </svg>
            </div>
          </div>
          
          <div className="mt-4 flex flex-wrap gap-2 justify-center">
            <span className="px-3 py-1 rounded-full bg-surface-light/5 text-xs text-slate-300 border border-white/5">Adv. Budget-Pro</span>
            <span className="px-3 py-1 rounded-full bg-surface-light/5 text-xs text-slate-300 border border-white/5">Top 5% Foodie</span>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-4">
          <Link href="/scan/capture" className="flex flex-col items-center justify-center gap-2 bg-surface-dark p-4 rounded-2xl border border-white/5 hover:bg-white/5 transition-colors group">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-background-dark transition-colors">
              <QrCode className="size-5" />
            </div>
            <span className="text-sm font-semibold text-white">Scan Bill</span>
          </Link>
          <Link href="/route/amanzi" className="flex flex-col items-center justify-center gap-2 bg-surface-dark p-4 rounded-2xl border border-white/5 hover:bg-white/5 transition-colors group">
            <div className="size-10 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-400 group-hover:bg-blue-500 group-hover:text-white transition-colors">
              <Car className="size-5" />
            </div>
            <span className="text-sm font-semibold text-white">Transport</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
