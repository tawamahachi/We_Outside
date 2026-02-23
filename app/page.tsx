import Link from 'next/link';
import { ScanLine, Flame, Star, Car, ArrowRight, Heart, Tent, Wine, Coffee } from 'lucide-react';

export default function Home() {
  return (
    <main className="flex-1 w-full max-w-md mx-auto pb-24">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-b border-slate-200 dark:border-[#23482f] px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="size-10 rounded-full overflow-hidden border-2 border-primary/50">
              <img alt="User Profile" className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuB5XQIOsyB_uY_bYJ6raRCFP7uZMUX0C60iKmQbTYbkziZQLSbO-BFtuls2uLQimTKfTClqbK1VlYBOnL1JyM_tqiE9pzRJHOqTxBerEUiia16hGcqJT_eEiKxeqlBCl6dBrfKQxbh8h4e5sXaMTYFvm61IibsSRnTnUlis2eB2uf0FV1XqpAQ4avfuRQTqofHjQenhESkxaZV52werU-kW-eB2J6RvuDBoMBu_H6W5vB-HzbIf0OQnoZmz97SmYYQ06QB-qUyA3vlD"/>
            </div>
            <div className="absolute bottom-0 right-0 size-3 bg-primary rounded-full border-2 border-background-dark"></div>
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight">Harare Vibe</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Pamberi ne enjoyment!</p>
          </div>
        </div>
        <Link href="/scan/capture" className="flex items-center justify-center size-10 rounded-full bg-card-dark text-primary hover:bg-primary/20 transition-colors">
          <ScanLine className="size-5" />
        </Link>
      </header>

      {/* Hero Section */}
      <div className="px-4 py-6">
        <h2 className="text-3xl font-bold mb-6 bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">Where&apos;s the vibe tonight?</h2>
        
        {/* Budget Slider Card */}
        <div className="bg-card-dark rounded-2xl p-6 border border-[#23482f] shadow-lg relative overflow-hidden group">
          <div className="absolute -top-10 -right-10 size-32 bg-primary/10 rounded-full blur-3xl group-hover:bg-primary/20 transition-all duration-500"></div>
          <div className="flex justify-between items-end mb-4 relative z-10">
            <div>
              <p className="text-sm font-medium text-slate-400 mb-1">My Budget</p>
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-primary">$25</span>
                <span className="text-sm text-slate-400 font-medium">/ person</span>
              </div>
            </div>
            <div className="bg-primary/20 text-primary px-3 py-1 rounded-full text-xs font-bold border border-primary/30 flex items-center gap-1">
              <Car className="size-3" />
              +$5 Taxi
            </div>
          </div>
          
          {/* Custom Range Slider */}
          <div className="relative w-full h-12 flex items-center touch-none">
            <div className="w-full h-2 bg-slate-700/50 rounded-full overflow-hidden relative">
              <div className="absolute top-0 left-0 h-full bg-gradient-to-r from-primary/60 to-primary w-[35%] rounded-full"></div>
            </div>
            <div className="absolute left-[35%] top-1/2 -translate-y-1/2 -translate-x-1/2 size-7 bg-white rounded-full shadow-[0_0_15px_rgba(19,236,91,0.5)] flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform">
              <div className="size-2 bg-primary rounded-full"></div>
            </div>
            <div className="absolute -bottom-1 w-full flex justify-between text-[10px] text-slate-500 font-medium uppercase tracking-wider">
              <span>$5</span>
              <span>$50</span>
              <span>$100+</span>
            </div>
          </div>
        </div>
      </div>

      {/* Vibe Selector Grid */}
      <div className="px-4 mb-8">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-slate-200">Pick a Vibe</h3>
          <button className="text-xs text-primary font-medium hover:underline">Reset</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button className="flex items-center gap-3 p-3 rounded-xl bg-card-dark border border-[#23482f] hover:border-primary/50 transition-all group active:scale-95">
            <div className="size-10 rounded-lg bg-[#2a4d36] text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-background-dark transition-colors">
              <Coffee className="size-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-slate-200">Cozy</p>
              <p className="text-[10px] text-slate-400">Chill & Relax</p>
            </div>
          </button>
          
          <button className="flex items-center gap-3 p-3 rounded-xl bg-primary/20 border border-primary text-white shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden active:scale-95">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>
            <div className="size-10 rounded-lg bg-primary text-background-dark flex items-center justify-center relative z-10">
              <Wine className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className="text-sm font-bold text-white">Lively</p>
              <p className="text-[10px] text-primary/80">Music & Buzz</p>
            </div>
            <div className="absolute top-2 right-2 text-primary">
              <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                <div className="size-2 rounded-full bg-background-dark"></div>
              </div>
            </div>
          </button>
          
          <button className="flex items-center gap-3 p-3 rounded-xl bg-card-dark border border-[#23482f] hover:border-primary/50 transition-all group active:scale-95">
            <div className="size-10 rounded-lg bg-[#2a4d36] text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-background-dark transition-colors">
              <Heart className="size-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-slate-200">Date Night</p>
              <p className="text-[10px] text-slate-400">Romantic Spots</p>
            </div>
          </button>
          
          <button className="flex items-center gap-3 p-3 rounded-xl bg-card-dark border border-[#23482f] hover:border-primary/50 transition-all group active:scale-95">
            <div className="size-10 rounded-lg bg-[#2a4d36] text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-background-dark transition-colors">
              <Tent className="size-5" />
            </div>
            <div className="text-left">
              <p className="text-sm font-bold text-slate-200">Outdoor</p>
              <p className="text-[10px] text-slate-400">Gardens & Sun</p>
            </div>
          </button>
        </div>
        
        <Link href="/map/interactive" className="w-full mt-4 py-4 bg-primary hover:bg-primary-dark text-background-dark font-extrabold text-lg rounded-xl shadow-lg shadow-primary/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98]">
          Find My Spot
          <ArrowRight className="size-5" />
        </Link>
      </div>

      {/* Top Rated Budget Spots */}
      <div className="pl-4 mt-8 mb-4">
        <div className="flex items-center justify-between pr-4 mb-4">
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Star className="size-5 text-accent-yellow fill-accent-yellow" />
            Top Rated Budget Spots
          </h3>
          <Link href="/history" className="text-xs text-primary font-medium">See All</Link>
        </div>
        
        <div className="flex overflow-x-auto gap-4 pb-6 snap-x snap-mandatory pr-4 hide-scrollbar" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          {/* Card 1 */}
          <Link href="/restaurant/gavas" className="min-w-[280px] snap-center bg-card-dark rounded-xl overflow-hidden border border-[#23482f] hover:border-[#2f5e3e] transition-colors group block">
            <div className="h-40 bg-slate-700 relative overflow-hidden">
              <img alt="Restaurant Interior" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" src="https://lh3.googleusercontent.com/aida-public/AB6AXuBoYoAdz6WqM8A1sXVxKJYF4i8Mtjwyt6eJkY0MLzy5z5s8N8FfitcdE7kgVDWQC7obTLAcBU0yBneCQYLDGyYHohof6kgFmlARBWgea2cBdOuJIlNIcZ-OynfkQYNsZ6dIo6cEJ3JZzZ-4ZXNGA7mul9ahr6eVTAIh9oIqOkesYe05p1CdABbkJ_NU77an7ZY96YQFJWiSecFBRRxgF5BFZmksy3luGXg0xebbHvidaLTt4JA98Mt9Ai_P3SIgPqRYpIJSxlggbeZY"/>
              <div className="absolute top-3 left-3 bg-background-dark/80 backdrop-blur-sm px-2 py-1 rounded-md flex items-center gap-1 border border-white/10">
                <Flame className="text-primary size-3" />
                <span className="text-[10px] font-bold text-white uppercase tracking-wide">Trending</span>
              </div>
              <div className="absolute bottom-3 right-3 bg-background-dark/90 px-2 py-1 rounded-md text-xs font-bold text-primary border border-primary/20">
                $$
              </div>
            </div>
            <div className="p-3">
              <div className="flex justify-between items-start mb-1">
                <h4 className="font-bold text-white text-lg truncate">Gava&apos;s Restaurant</h4>
                <div className="flex items-center gap-0.5 bg-yellow-500/10 px-1.5 py-0.5 rounded text-accent-yellow">
                  <span className="text-xs font-bold">4.8</span>
                  <Star className="size-2.5 fill-current" />
                </div>
              </div>
              <p className="text-xs text-slate-400 mb-3 line-clamp-1">Belgravia Sports Club • Traditional Cuisine</p>
              <div className="flex items-center justify-between pt-3 border-t border-[#23482f]">
                <div className="flex items-center gap-1.5 text-xs text-slate-300">
                  <Car className="size-4 text-slate-500" />
                  <span>~$5 from here</span>
                </div>
                <span className="text-xs text-primary font-medium">View Menu</span>
              </div>
            </div>
          </Link>
          
          {/* Card 2 */}
          <Link href="/restaurant/amanzi" className="min-w-[280px] snap-center bg-card-dark rounded-xl overflow-hidden border border-[#23482f] hover:border-[#2f5e3e] transition-colors group block">
            <div className="h-40 bg-slate-700 relative overflow-hidden">
              <img alt="Cafe Garden" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" src="https://lh3.googleusercontent.com/aida-public/AB6AXuCAfn_vMH44Z5zZXUd-raVUQ208J1Qm3aHpolegx_6z9SZFsyB3yKuulox8kfWah7OHCGushFBBW5edwK0rTXiZWm-CKzjoquTZ--QyFYwiicrL1YI01krxJ7OI0Z08BSgPHzNl5KYz_dBGicM1UAwl93m8stcSOvJAbIS2IQZnAR-nRs5mx6G781sCNRoJe4FcQk-RxF9rINM2_qG7L7A38vejxKeuIz5uu6F3t6vgHb5j0-2yrDHi1kmaruIRWlXq5kqUEpnK-CQF"/>
              <div className="absolute bottom-3 right-3 bg-background-dark/90 px-2 py-1 rounded-md text-xs font-bold text-white border border-white/20">
                $$$
              </div>
            </div>
            <div className="p-3">
              <div className="flex justify-between items-start mb-1">
                <h4 className="font-bold text-white text-lg truncate">Amanzi Restaurant</h4>
                <div className="flex items-center gap-0.5 bg-yellow-500/10 px-1.5 py-0.5 rounded text-accent-yellow">
                  <span className="text-xs font-bold">4.6</span>
                  <Star className="size-2.5 fill-current" />
                </div>
              </div>
              <p className="text-xs text-slate-400 mb-3 line-clamp-1">Highlands • Garden Cafe & Bar</p>
              <div className="flex items-center justify-between pt-3 border-t border-[#23482f]">
                <div className="flex items-center gap-1.5 text-xs text-slate-300">
                  <Car className="size-4 text-slate-500" />
                  <span>~$8 from here</span>
                </div>
                <span className="text-xs text-primary font-medium">View Menu</span>
              </div>
            </div>
          </Link>
        </div>
      </div>
    </main>
  );
}
