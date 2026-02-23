import Link from 'next/link';
import { ChevronDown, History as HistoryIcon } from 'lucide-react';

export default function History() {
  return (
    <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden max-w-md mx-auto border-x border-surface-dark shadow-2xl">
      {/* Sticky Header */}
      <header className="sticky top-0 z-50 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-b border-white/5 px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight">Vibe History</h1>
        <div className="flex items-center gap-2">
          <button className="flex items-center gap-1 text-sm font-medium text-primary hover:text-primary/80 transition-colors">
            <span>This Month</span>
            <ChevronDown className="size-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-6 pb-24 pt-6">
        {/* Vibe Summary Card */}
        <section className="mb-8">
          <div className="bg-surface-dark rounded-2xl p-6 shadow-lg border border-white/5">
            <div className="flex flex-col items-center">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-6">Vibe Summary</h2>
              
              {/* Donut Chart Visualization */}
              <div className="relative w-48 h-48 flex items-center justify-center mb-6">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#2A4535" strokeWidth="12"></circle>
                  <circle className="drop-shadow-[0_0_10px_rgba(19,236,91,0.3)]" cx="50" cy="50" fill="transparent" r="40" stroke="#13ec5b" strokeDasharray="113 251" strokeDashoffset="0" strokeLinecap="round" strokeWidth="12"></circle>
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#ffffff" strokeDasharray="75 251" strokeDashoffset="-120" strokeLinecap="round" strokeWidth="12"></circle>
                  <circle cx="50" cy="50" fill="transparent" r="40" stroke="#4a7c5f" strokeDasharray="63 251" strokeDashoffset="-200" strokeLinecap="round" strokeWidth="12"></circle>
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-bold text-white">14</span>
                  <span className="text-xs text-slate-400">Outings</span>
                </div>
              </div>
              
              {/* Legend */}
              <div className="flex flex-wrap justify-center gap-4 w-full">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-primary shadow-[0_0_8px_rgba(19,236,91,0.5)]"></span>
                  <span className="text-xs font-medium text-slate-300">Cozy (45%)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-white"></span>
                  <span className="text-xs font-medium text-slate-300">Lively (30%)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-[#4a7c5f]"></span>
                  <span className="text-xs font-medium text-slate-300">Chill (25%)</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Timeline Section */}
        <section>
          <h3 className="text-lg font-bold mb-6 flex items-center gap-2">
            <HistoryIcon className="text-primary size-5" />
            Recent Activity
          </h3>
          <div className="relative space-y-8 pl-4">
            <div className="absolute left-[21px] top-2 bottom-0 w-0.5 bg-gradient-to-b from-primary/50 via-surface-dark to-transparent"></div>
            
            {/* Entry 1 */}
            <div className="relative pl-8">
              <div className="absolute left-[14px] top-6 h-4 w-4 rounded-full border-4 border-background-dark bg-primary z-10 shadow-[0_0_10px_rgba(19,236,91,0.6)]"></div>
              <div className="text-xs font-medium text-primary mb-2">Yesterday, 7:30 PM</div>
              <div className="bg-surface-dark rounded-xl p-4 border border-white/5 hover:border-primary/30 transition-colors shadow-lg group">
                <div className="flex gap-4 mb-3">
                  <div className="h-16 w-16 flex-shrink-0 rounded-lg overflow-hidden bg-slate-800">
                    <img alt="Cozy restaurant interior with warm lighting" className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-500" src="https://lh3.googleusercontent.com/aida-public/AB6AXuBFU0TPcuAOD5oPpDwqXF2YHEL0cdGx_f11CrtnfbqbIWJ7NNcORYivZsCoeaR9PC_y_9yCrWCxeDSHIyAf1meddEVIKn5ldl10H2FH_cJzPsv2yhDFeyTKfveIxKpnOrKxda1UGi7NJDT855FHPV0wfsMpZ4dLFNjvIQuhqQV9_PIlaV3llz0cPskYfAifJg6-3jhsNL9wJBmAXpd3s37kN9GNYftdRtSlT8Phbr43dC-5LyrD8owPetaNUlE1fDQ4wC3nLZd02AJv"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start mb-1">
                      <h4 className="font-bold text-white truncate text-base">Amanzi Restaurant</h4>
                      <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary text-[10px] font-bold uppercase tracking-wide border border-primary/20">Cozy</span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">Highlands, Harare</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-300">Budget</span>
                    <span className="text-primary">$22 / $25</span>
                  </div>
                  <div className="h-2 w-full bg-black/40 rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{width: '88%'}}></div>
                  </div>
                  <p className="text-[10px] text-slate-500 text-right">You saved $3 on this meal!</p>
                </div>
              </div>
            </div>

            {/* Entry 2 */}
            <div className="relative pl-8">
              <div className="absolute left-[14px] top-6 h-4 w-4 rounded-full border-4 border-background-dark bg-white z-10"></div>
              <div className="text-xs font-medium text-slate-400 mb-2">12 Oct, 1:15 PM</div>
              <div className="bg-surface-dark rounded-xl p-4 border border-white/5 hover:border-white/20 transition-colors shadow-lg group">
                <div className="flex gap-4 mb-3">
                  <div className="h-16 w-16 flex-shrink-0 rounded-lg overflow-hidden bg-slate-800">
                    <img alt="Outdoor market food stall with vibrant food" className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-500" src="https://lh3.googleusercontent.com/aida-public/AB6AXuCKkaEydhPYBtxA6pyojH02gTJ93rQo5qddzEJlV8qp8lXCVfw5OJh6TD_P3MjCGPiu-blY0CJ-YB9ZHfVS-cS1JI72F4eEv9J1SRIDqbumbXNolGnivN-WZmXRbtskzYJFIR99tg5H6lpsR4tu6V1CRBh4gWrR5jcmAFbfguZjNePPLja3URAFfydr9Ue04NGtSrkKzakLHms9Fx-FFS79iPmd0g8041Z9kUru6KagF3WRULrG56vmc91hS9lHoRZcLlVSS0sC6tRO"/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start mb-1">
                      <h4 className="font-bold text-white truncate text-base">The Village Market</h4>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-white text-[10px] font-bold uppercase tracking-wide border border-white/10">Lively</span>
                    </div>
                    <p className="text-xs text-slate-400 truncate">Borrowdale, Harare</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-300">Budget</span>
                    <span className="text-yellow-400">$12 / $10</span>
                  </div>
                  <div className="h-2 w-full bg-black/40 rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-400 rounded-full" style={{width: '100%'}}></div>
                  </div>
                  <p className="text-[10px] text-slate-500 text-right">Over budget by $2</p>
                </div>
              </div>
            </div>
            
          </div>
        </section>
      </main>
    </div>
  );
}
