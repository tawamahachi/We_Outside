'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ScanLine, Flame, Star, Car, ArrowRight, Heart, Tent, Wine, Coffee, Music, Utensils, Users } from 'lucide-react';

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  location: string;
  description: string;
  rating: number;
  priceLevel: string;
  image: string;
  trending: boolean;
  estimatedTaxi: number;
  costPerPerson: number;
  vibes: string[];
}

export default function Home() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [budget, setBudget] = useState(25);
  const [includeTaxi, setIncludeTaxi] = useState(true);
  const [selectedVibe, setSelectedVibe] = useState<string | null>(null);

  const router = useRouter();

  const toggleVibe = (vibe: string) => {
    setSelectedVibe(prev => prev === vibe ? null : vibe);
  };

  useEffect(() => {
    async function fetchRestaurants() {
      try {
        const response = await fetch('/api/restaurants');
        if (response.ok) {
          const data = await response.json();
          setRestaurants(data);
        }
      } catch (error: any) {
        console.error("Failed to fetch restaurants:", error.message || error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchRestaurants();
  }, []);

  const filteredRestaurants = restaurants.filter(spot => {
    const totalCost = spot.costPerPerson + (includeTaxi ? spot.estimatedTaxi : 0);
    const matchesBudget = totalCost <= budget;
    const matchesVibe = selectedVibe ? spot.vibes.includes(selectedVibe) : true;
    return matchesBudget && matchesVibe;
  });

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
                <span className="text-4xl font-extrabold text-primary">${budget}</span>
                <span className="text-sm text-slate-400 font-medium">/ person</span>
              </div>
            </div>
            <button 
              onClick={() => setIncludeTaxi(!includeTaxi)}
              className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1 transition-colors ${includeTaxi ? 'bg-primary/20 text-primary border-primary/30' : 'bg-slate-800 text-slate-400 border-slate-700'}`}
            >
              <Car className="size-3" />
              {includeTaxi ? '+$5 Taxi' : 'No Taxi'}
            </button>
          </div>
          
          {/* Custom Range Slider */}
          <div className="relative w-full h-12 flex items-center touch-none">
            <input 
              type="range" 
              min="5" 
              max="100" 
              value={budget} 
              onChange={(e) => setBudget(parseInt(e.target.value))}
              className="absolute w-full z-20 opacity-0 cursor-pointer h-full"
            />
            <div className="w-full h-2 bg-slate-700/50 rounded-full overflow-hidden relative z-0">
              <div className="absolute top-0 left-0 h-full bg-gradient-to-r from-primary/60 to-primary rounded-full" style={{ width: `${(budget - 5) / 95 * 100}%` }}></div>
            </div>
            <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-7 bg-white rounded-full shadow-[0_0_15px_rgba(19,236,91,0.5)] flex items-center justify-center pointer-events-none z-10 transition-transform" style={{ left: `${(budget - 5) / 95 * 100}%` }}>
              <div className="size-2 bg-primary rounded-full"></div>
            </div>
            <div className="absolute -bottom-1 w-full flex justify-between text-[10px] text-slate-500 font-medium uppercase tracking-wider pointer-events-none">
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
          <button 
            onClick={() => setSelectedVibe(null)}
            className={`text-xs font-medium hover:underline transition-colors ${selectedVibe ? 'text-primary' : 'text-slate-500'}`}
          >
            Reset
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button 
            onClick={() => toggleVibe('Cozy')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Cozy' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Cozy' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Cozy'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Coffee className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Cozy' ? 'text-white' : 'text-slate-200'}`}>Cozy</p>
              <p className={`text-[10px] ${selectedVibe === 'Cozy' ? 'text-primary/80' : 'text-slate-400'}`}>Chill & Relax</p>
            </div>
            {selectedVibe === 'Cozy' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>
          
          <button 
            onClick={() => toggleVibe('Lively')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Lively' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Lively' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Lively'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Wine className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Lively' ? 'text-white' : 'text-slate-200'}`}>Lively</p>
              <p className={`text-[10px] ${selectedVibe === 'Lively' ? 'text-primary/80' : 'text-slate-400'}`}>Music & Buzz</p>
            </div>
            {selectedVibe === 'Lively' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>
          
          <button 
            onClick={() => toggleVibe('Date Night')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Date Night' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Date Night' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Date Night'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Heart className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Date Night' ? 'text-white' : 'text-slate-200'}`}>Date Night</p>
              <p className={`text-[10px] ${selectedVibe === 'Date Night' ? 'text-primary/80' : 'text-slate-400'}`}>Romantic Spots</p>
            </div>
            {selectedVibe === 'Date Night' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>
          
          <button 
            onClick={() => toggleVibe('Outdoor')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Outdoor' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Outdoor' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Outdoor'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Tent className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Outdoor' ? 'text-white' : 'text-slate-200'}`}>Outdoor</p>
              <p className={`text-[10px] ${selectedVibe === 'Outdoor' ? 'text-primary/80' : 'text-slate-400'}`}>Gardens & Sun</p>
            </div>
            {selectedVibe === 'Outdoor' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>

          <button 
            onClick={() => toggleVibe('Fine Dining')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Fine Dining' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Fine Dining' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Fine Dining'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Utensils className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Fine Dining' ? 'text-white' : 'text-slate-200'}`}>Fine Dining</p>
              <p className={`text-[10px] ${selectedVibe === 'Fine Dining' ? 'text-primary/80' : 'text-slate-400'}`}>Upscale Eats</p>
            </div>
            {selectedVibe === 'Fine Dining' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>

          <button 
            onClick={() => toggleVibe('Casual')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Casual' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Casual' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Casual'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Users className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Casual' ? 'text-white' : 'text-slate-200'}`}>Casual</p>
              <p className={`text-[10px] ${selectedVibe === 'Casual' ? 'text-primary/80' : 'text-slate-400'}`}>Friends & Family</p>
            </div>
            {selectedVibe === 'Casual' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>

          <button 
            onClick={() => toggleVibe('Trendy')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Trendy' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Trendy' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Trendy'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Flame className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Trendy' ? 'text-white' : 'text-slate-200'}`}>Trendy</p>
              <p className={`text-[10px] ${selectedVibe === 'Trendy' ? 'text-primary/80' : 'text-slate-400'}`}>Hot Right Now</p>
            </div>
            {selectedVibe === 'Trendy' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>

          <button 
            onClick={() => toggleVibe('Live Music')}
            className={`flex items-center gap-3 p-3 rounded-xl border transition-all group active:scale-95 ${
              selectedVibe === 'Live Music' 
                ? 'bg-primary/20 border-primary shadow-[0_0_15px_rgba(19,236,91,0.1)] relative overflow-hidden' 
                : 'bg-card-dark border-[#23482f] hover:border-primary/50'
            }`}
          >
            {selectedVibe === 'Live Music' && <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent"></div>}
            <div className={`size-10 rounded-lg flex items-center justify-center transition-colors relative z-10 ${
              selectedVibe === 'Live Music'
                ? 'bg-primary text-background-dark'
                : 'bg-[#2a4d36] text-primary group-hover:bg-primary group-hover:text-background-dark'
            }`}>
              <Music className="size-5" />
            </div>
            <div className="text-left relative z-10">
              <p className={`text-sm font-bold ${selectedVibe === 'Live Music' ? 'text-white' : 'text-slate-200'}`}>Live Music</p>
              <p className={`text-[10px] ${selectedVibe === 'Live Music' ? 'text-primary/80' : 'text-slate-400'}`}>Bands & DJs</p>
            </div>
            {selectedVibe === 'Live Music' && (
              <div className="absolute top-2 right-2 text-primary">
                <div className="size-4 rounded-full bg-primary flex items-center justify-center">
                  <div className="size-2 rounded-full bg-background-dark"></div>
                </div>
              </div>
            )}
          </button>
        </div>
        
        <button
          onClick={() => {
            const params = new URLSearchParams({ budget: String(budget), includeTaxi: String(includeTaxi) });
            if (selectedVibe) params.set('vibe', selectedVibe);
            router.push(`/plan?${params}`);
          }}
          className="w-full mt-4 py-4 bg-primary hover:bg-primary-dark text-background-dark font-extrabold text-lg rounded-xl shadow-lg shadow-primary/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
        >
          Find My Spot
          <ArrowRight className="size-5" />
        </button>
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
          {isLoading ? (
            // Loading Skeletons
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="min-w-[280px] snap-center bg-card-dark rounded-xl overflow-hidden border border-[#23482f] animate-pulse">
                <div className="h-40 bg-slate-800"></div>
                <div className="p-3 space-y-3">
                  <div className="h-6 bg-slate-800 rounded w-3/4"></div>
                  <div className="h-4 bg-slate-800 rounded w-1/2"></div>
                  <div className="h-8 bg-slate-800 rounded w-full mt-4"></div>
                </div>
              </div>
            ))
          ) : filteredRestaurants.length === 0 ? (
            <div className="w-full py-10 text-center text-slate-400">
              <p>No spots found matching your vibe and budget.</p>
              <button onClick={() => {setBudget(100); setSelectedVibe(null);}} className="mt-2 text-primary text-sm font-bold">Clear Filters</button>
            </div>
          ) : (
            filteredRestaurants.map((spot) => (
              <Link key={spot.id} href={`/restaurant/${spot.slug}`} className="min-w-[280px] snap-center bg-card-dark rounded-xl overflow-hidden border border-[#23482f] hover:border-[#2f5e3e] transition-colors group block">
                <div className="h-40 bg-slate-700 relative overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt={spot.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" src={spot.image}/>
                  {spot.trending && (
                    <div className="absolute top-3 left-3 bg-background-dark/80 backdrop-blur-sm px-2 py-1 rounded-md flex items-center gap-1 border border-white/10">
                      <Flame className="text-primary size-3" />
                      <span className="text-[10px] font-bold text-white uppercase tracking-wide">Trending</span>
                    </div>
                  )}
                  <div className="absolute bottom-3 right-3 bg-background-dark/90 px-2 py-1 rounded-md text-xs font-bold text-primary border border-primary/20">
                    {spot.priceLevel}
                  </div>
                </div>
                <div className="p-3">
                  <div className="flex justify-between items-start mb-1">
                    <h4 className="font-bold text-white text-lg truncate">{spot.name}</h4>
                    <div className="flex items-center gap-0.5 bg-yellow-500/10 px-1.5 py-0.5 rounded text-accent-yellow">
                      <span className="text-xs font-bold">{spot.rating}</span>
                      <Star className="size-2.5 fill-current" />
                    </div>
                  </div>
                  <p className="text-xs text-slate-400 mb-3 line-clamp-1">{spot.location} • {spot.description}</p>
                  <div className="flex items-center justify-between pt-3 border-t border-[#23482f]">
                    <div className="flex items-center gap-1.5 text-xs text-slate-300">
                      <Car className="size-4 text-slate-500" />
                      <span>~${spot.estimatedTaxi} from here</span>
                    </div>
                    <span className="text-xs text-primary font-medium">View Menu</span>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
