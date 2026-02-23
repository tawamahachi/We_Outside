import Link from 'next/link';
import { Search, SlidersHorizontal, User, CheckCircle, Layers, Crosshair, Map as MapIcon, Heart, MessageSquare, UserCircle, Navigation, Bookmark, Star, Car } from 'lucide-react';

export default function InteractiveMap() {
  return (
    <div className="bg-background-light dark:bg-background-dark font-display h-screen w-full overflow-hidden flex flex-col relative max-w-md mx-auto">
      {/* Map Background Simulation */}
      <div className="absolute inset-0 z-0 bg-[#1a1d21] overflow-hidden" style={{
        backgroundImage: 'linear-gradient(#24282e 2px, transparent 2px), linear-gradient(90deg, #24282e 2px, transparent 2px)',
        backgroundSize: '100px 100px',
        backgroundPosition: 'center'
      }}>
        {/* Simulated Streets */}
        <div className="absolute bg-[#2c3138] rounded-full h-4 w-[120%] -rotate-12 top-1/4 -left-10"></div>
        <div className="absolute bg-[#2c3138] rounded-full h-3 w-[80%] rotate-45 top-1/2 left-1/4"></div>
        <div className="absolute bg-[#2c3138] rounded-full h-6 w-[100%] -rotate-6 bottom-1/4 -right-20"></div>
        <div className="absolute bg-[#2c3138] rounded-full h-3 w-[60%] rotate-90 top-10 right-1/3"></div>
        
        {/* Parks/Green Areas */}
        <div className="absolute top-20 right-10 w-64 h-48 bg-[#1e3a24] rounded-[3rem] opacity-40 blur-xl"></div>
        <div className="absolute bottom-40 left-20 w-80 h-64 bg-[#1e3a24] rounded-[4rem] opacity-30 blur-2xl"></div>
        
        {/* Markers */}
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-10">
          <div className="relative flex items-center justify-center w-12 h-12">
            <div className="absolute w-full h-full bg-primary/30 rounded-full animate-ping"></div>
            <div className="w-4 h-4 bg-primary border-2 border-white rounded-full shadow-lg z-10"></div>
          </div>
        </div>
        
        <div className="absolute top-[40%] right-[25%] z-20 flex flex-col items-center cursor-pointer group">
          <div className="bg-purple-500 text-white p-2.5 rounded-full shadow-[0_0_15px_rgba(168,85,247,0.5)] border-2 border-background-dark transform transition-transform hover:scale-110">
            <span className="text-sm">🍷</span>
          </div>
          <div className="mt-1 px-2 py-0.5 bg-background-dark/80 backdrop-blur-md rounded-md border border-white/10 text-xs text-white font-medium">News Cafe</div>
        </div>
        
        <div className="absolute top-[25%] left-[20%] z-10 flex flex-col items-center cursor-pointer opacity-80 hover:opacity-100 hover:z-20 transition-opacity">
          <div className="bg-orange-500 text-white p-2 rounded-full shadow-[0_0_15px_rgba(249,115,22,0.4)] border-2 border-background-dark">
            <span className="text-sm">☕</span>
          </div>
        </div>
        
        <div className="absolute bottom-[35%] left-[30%] z-10 flex flex-col items-center cursor-pointer opacity-80 hover:opacity-100 hover:z-20 transition-opacity">
          <div className="bg-primary text-background-dark p-2 rounded-full shadow-[0_0_15px_rgba(17,212,33,0.4)] border-2 border-background-dark">
            <span className="text-sm font-bold">$</span>
          </div>
        </div>
        
        <div className="absolute bottom-[20%] right-[35%] z-10 flex flex-col items-center cursor-pointer opacity-80 hover:opacity-100 hover:z-20 transition-opacity">
          <div className="bg-teal-500 text-white p-2 rounded-full shadow-[0_0_15px_rgba(20,184,166,0.4)] border-2 border-background-dark">
            <span className="text-sm">🎵</span>
          </div>
        </div>
      </div>

      {/* UI Overlay Layer */}
      <div className="relative z-30 flex flex-col h-full pointer-events-none">
        {/* Top Bar Area */}
        <div className="pt-12 px-4 pb-2 bg-gradient-to-b from-background-dark/90 to-transparent pointer-events-auto">
          <div className="flex gap-3 mb-4">
            <label className="flex-1 h-12 relative group cursor-text">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className="size-5 text-gray-400 group-focus-within:text-primary" />
              </div>
              <input className="block w-full h-full pl-10 pr-12 py-2 rounded-full bg-background-dark/80 backdrop-blur-md border border-white/10 text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent shadow-lg text-sm" placeholder="Find a spot in Harare..." type="text"/>
              <div className="absolute inset-y-0 right-0 pr-1.5 flex items-center">
                <button className="p-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-full transition-colors">
                  <SlidersHorizontal className="size-4" />
                </button>
              </div>
            </label>
            <button className="h-12 w-12 flex items-center justify-center rounded-full bg-background-dark/80 backdrop-blur-md border border-white/10 text-white shadow-lg active:scale-95 transition-transform">
              <User className="size-5" />
            </button>
          </div>
          
          <div className="flex gap-2 overflow-x-auto pb-2" style={{scrollbarWidth: 'none', msOverflowStyle: 'none'}}>
            <button className="flex items-center gap-1.5 px-4 h-9 rounded-full bg-primary text-background-dark font-semibold text-sm whitespace-nowrap shadow-[0_0_10px_rgba(17,212,33,0.3)]">
              <CheckCircle className="size-4" />
              Under $20
            </button>
            <button className="flex items-center gap-1.5 px-4 h-9 rounded-full bg-background-dark/80 backdrop-blur-md border border-white/10 text-gray-300 font-medium text-sm whitespace-nowrap hover:bg-white/5 transition-colors">
              Open Now
            </button>
            <button className="flex items-center gap-1.5 px-4 h-9 rounded-full bg-background-dark/80 backdrop-blur-md border border-white/10 text-gray-300 font-medium text-sm whitespace-nowrap hover:bg-white/5 transition-colors">
              <span className="w-2 h-2 rounded-full bg-purple-500"></span>
              Lively
            </button>
            <button className="flex items-center gap-1.5 px-4 h-9 rounded-full bg-background-dark/80 backdrop-blur-md border border-white/10 text-gray-300 font-medium text-sm whitespace-nowrap hover:bg-white/5 transition-colors">
              <span className="w-2 h-2 rounded-full bg-orange-500"></span>
              Cozy
            </button>
          </div>
        </div>

        <div className="flex-1 pointer-events-none"></div>

        {/* Right Side Floating Actions */}
        <div className="absolute right-4 bottom-[280px] flex flex-col gap-3 pointer-events-auto">
          <button className="h-12 w-12 flex items-center justify-center rounded-full bg-background-dark/90 backdrop-blur-md border border-white/10 text-white shadow-lg hover:bg-background-dark transition-colors">
            <Layers className="size-5" />
          </button>
          <button className="h-12 w-12 flex items-center justify-center rounded-full bg-background-dark/90 backdrop-blur-md border border-white/10 text-white shadow-lg hover:bg-background-dark transition-colors">
            <Crosshair className="size-5" />
          </button>
        </div>

        {/* Bottom Sheet / Quick Look Card */}
        <div className="px-4 pb-24 pointer-events-auto">
          <div className="bg-[#191e1a]/95 backdrop-blur-xl border border-white/10 rounded-[2rem] p-1 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
            <div className="flex flex-col">
              <div className="relative h-40 rounded-[1.5rem] overflow-hidden mb-3 group">
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent z-10"></div>
                <img alt="Interior of a lively restaurant with dim lighting" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" src="https://lh3.googleusercontent.com/aida-public/AB6AXuAdsMG_EWYxp71pxHKIZyeRDlukUwnVG18853T9kmzcQ878fgUBRcO9fTsFvy7ElsedJBPfsOfJJYXWcZMmEf1o2x6psxnOkxtR3CEVloZQ2S5hNRhuzBUJL-VHdQ78VwGIToGloeXtuB9a_Ijld06eyH2Z2XVjk9B2QjOiZb5Xp4UO-jEujduvCN5waBVdMtXN8ow_JPZaetj62IIvAjNI6zJKfVTOtS36nrjCrqcIrqIUws9eoCe_f_3sBT7WRZ1OG7p2Wt8WzqQF"/>
                <div className="absolute top-3 left-3 z-20 flex gap-2">
                  <span className="px-3 py-1 bg-purple-500/90 backdrop-blur-sm text-white text-xs font-bold rounded-full border border-white/10">Lively</span>
                  <span className="px-3 py-1 bg-black/50 backdrop-blur-sm text-white text-xs font-medium rounded-full border border-white/10 flex items-center gap-1">
                    <Star className="size-3 text-yellow-400 fill-yellow-400" /> 4.8
                  </span>
                </div>
                <div className="absolute bottom-3 left-3 z-20">
                  <h2 className="text-white text-xl font-bold font-display leading-tight drop-shadow-md">News Cafe - Borrowsdale</h2>
                  <p className="text-gray-300 text-sm font-medium drop-shadow-md">Fife Ave Shopping Centre</p>
                </div>
              </div>
              
              <div className="px-3 pb-3">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2 text-primary font-medium text-sm">
                      <CheckCircle className="size-4" />
                      <span>Fits your $25 budget!</span>
                    </div>
                    <div className="flex items-center gap-2 text-gray-400 text-xs">
                      <Car className="size-4" />
                      <span>~$4 Hwindi ride (5 mins)</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-white font-bold text-lg">$$</p>
                    <p className="text-green-400 text-xs font-medium">Open Now</p>
                  </div>
                </div>
                <div className="flex gap-2 h-12">
                  <button className="flex-1 bg-primary hover:bg-green-500 text-background-dark font-bold rounded-full transition-colors flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(17,212,33,0.3)]">
                    <span>View Menu</span>
                  </button>
                  <button className="w-12 bg-[#2a302c] hover:bg-[#343b36] text-white rounded-full flex items-center justify-center border border-white/5 transition-colors">
                    <Navigation className="size-5" />
                  </button>
                  <button className="w-12 bg-[#2a302c] hover:bg-[#343b36] text-white rounded-full flex items-center justify-center border border-white/5 transition-colors">
                    <Bookmark className="size-5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
