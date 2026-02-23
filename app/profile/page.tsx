import Link from 'next/link';
import { ArrowLeft, Settings, MapPin, Zap, Wallet, TrendingUp, Brain, QrCode, Car } from 'lucide-react';

export default function Profile() {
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
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="size-28 rounded-full bg-cover bg-center border-4 border-surface-dark shadow-xl" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuBcmDUKL5Pmljj4Llpf6v0N3OG5PMpPsgZRV8KLmoylzJk-2jgJ1UKKRTz7ydHIkDXImSahLumkcThuK4jr9tXOz9kxDugOVv3DHdhCp45LZzTKiI3zUrFvpGDxelsF-ZfA6DQxDVYxn84zQA414iKnPLFqDiw1nUjyAMY4BnrtVylzb3tlm44h9MWXOSfLm3ivO0C4gAeKe0I8w-iUzgJfksJOen8pxVhsC2M1WWmgcKpjeim8BINj5dMKHSan7IGVJ4PK7ZStQ6bc')"}}>
            </div>
            <div className="absolute bottom-0 right-0 bg-primary text-background-dark p-1.5 rounded-full border-4 border-background-dark flex items-center justify-center">
              <span className="material-symbols-outlined text-sm font-bold" style={{fontSize: '16px'}}>verified</span>
            </div>
          </div>
          <div className="flex flex-col items-center text-center">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Tinashe M.</h1>
            <div className="flex items-center gap-2 mt-1">
              <MapPin className="text-primary size-4" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Harare, Zimbabwe</p>
            </div>
            <div className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-surface-dark border border-primary/20 shadow-sm">
              <Zap className="text-primary size-4" />
              <span className="text-sm font-bold text-primary tracking-wide">LEVEL 5: LOCAL LEGEND</span>
            </div>
          </div>
        </div>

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
