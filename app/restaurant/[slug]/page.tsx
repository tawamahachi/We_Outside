'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Share, Heart, Wallet, Car, Bot, Clock, Phone, MapPin, PhoneCall, Music, Plus, Star, ScanLine } from 'lucide-react';
import dynamic from 'next/dynamic';

const RestaurantMap = dynamic(() => import('@/components/RestaurantMap'), { ssr: false });

export default function RestaurantPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [restaurant, setRestaurant] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRestaurant = async () => {
      try {
        const res = await fetch(`/api/restaurants/${slug}`);
        if (!res.ok) {
          throw new Error('Restaurant not found');
        }
        const data = await res.json();
        setRestaurant(data);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (slug) {
      fetchRestaurant();
    }
  }, [slug]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-background-dark text-white">Loading...</div>;
  }

  if (error || !restaurant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background-dark text-white p-4">
        <h1 className="text-2xl font-bold mb-4">Restaurant Not Found</h1>
        <p className="text-slate-400 mb-6">{error}</p>
        <Link href="/" className="bg-primary text-background-dark px-6 py-2 rounded-full font-bold">
          Go Home
        </Link>
      </div>
    );
  }

  // Render Amanzi style
  if (slug === 'amanzi') {
    return (
      <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100 min-h-screen flex flex-col antialiased selection:bg-primary selection:text-background-dark max-w-md mx-auto">
        {/* Hero Section */}
        <div className="relative w-full h-80 shrink-0">
          <div className="absolute inset-0 bg-cover bg-center" style={{backgroundImage: `url('${restaurant.image}')`}}>
            <div className="absolute inset-0 bg-gradient-to-t from-background-dark via-background-dark/40 to-transparent"></div>
          </div>
          
          <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center z-10">
            <Link href="/" className="flex items-center justify-center size-10 rounded-full bg-background-dark/50 backdrop-blur-sm border border-white/10 text-white hover:bg-background-dark/80 transition-colors">
              <ArrowLeft className="size-5" />
            </Link>
            <div className="flex gap-3">
              <button className="flex items-center justify-center size-10 rounded-full bg-background-dark/50 backdrop-blur-sm border border-white/10 text-white hover:bg-background-dark/80 transition-colors">
                <Share className="size-5" />
              </button>
              <button className="flex items-center justify-center size-10 rounded-full bg-background-dark/50 backdrop-blur-sm border border-white/10 text-white hover:bg-background-dark/80 transition-colors">
                <Heart className="size-5" />
              </button>
            </div>
          </div>

          <div className="absolute bottom-0 left-0 w-full p-5 pb-6">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-primary/20 backdrop-blur-md border border-primary/40 rounded-full mb-3">
              <span className="text-primary text-xs font-bold uppercase tracking-wider">{restaurant.vibe}</span>
            </div>
            <h1 className="text-3xl font-bold text-white mb-1 leading-tight">{restaurant.name}</h1>
            <div className="flex items-center text-slate-300 text-sm gap-2">
              <span className="flex items-center text-yellow-400 font-bold">
                ★ {restaurant.rating}
              </span>
              <span>•</span>
              <span>{restaurant.location}</span>
              <span>•</span>
              <span className="text-primary font-medium">{restaurant.priceLevel}</span>
            </div>
          </div>
        </div>

        {/* Main Content Container */}
        <div className="flex-1 px-4 py-6 pb-24 space-y-6">
          {/* Budget Breakdown Card */}
          <section>
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="text-xl font-bold tracking-tight">Budget Breakdown</h2>
              <button className="text-primary text-sm font-medium hover:underline">Edit Budget</button>
            </div>
            <div className="bg-surface-dark rounded-xl p-5 border border-white/5 shadow-lg">
              <div className="flex justify-between items-center pb-4 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                    <Wallet className="size-5" />
                  </div>
                  <div>
                    <p className="text-slate-400 text-xs font-medium uppercase tracking-wider">Total Budget</p>
                    <p className="text-white font-bold text-lg">$25.00</p>
                  </div>
                </div>
              </div>
              
              <div className="py-4 border-b border-white/10 space-y-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className="size-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-400">
                      <Car className="size-4" />
                    </div>
                    <div>
                      <p className="text-slate-300 text-sm font-medium">Transport (Hwindi Est.)</p>
                      <p className="text-slate-500 text-xs">CBD to Highlands</p>
                    </div>
                  </div>
                  <p className="text-red-400 font-bold">-$4.00</p>
                </div>
              </div>
              
              <div className="pt-4 flex justify-between items-center">
                <p className="text-slate-300 font-medium">Available for Food</p>
                <p className="text-primary text-2xl font-bold">$21.00</p>
              </div>
            </div>
          </section>

          {/* AI Meal Match */}
          <section>
            <div className="flex items-center gap-2 mb-3 px-1">
              <Bot className="size-5 text-primary" />
              <h2 className="text-lg font-bold tracking-tight">AI Menu Match</h2>
            </div>
            <div className="bg-surface-dark rounded-xl overflow-hidden border border-white/5">
              <div className="p-4 bg-primary/5 border-b border-white/5">
                <p className="text-sm text-slate-300">Based on your <span className="text-white font-bold">$21.00</span> dining budget, we found this perfect combo:</p>
              </div>
              
              {restaurant.menuHighlights.map((item: any, index: number) => (
                <div key={index} className="p-4 flex gap-4 border-b border-white/5">
                  <div className="size-16 rounded-lg bg-cover bg-center shrink-0" style={{backgroundImage: `url('${item.image}')`}}></div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start">
                      <h3 className="font-bold text-white text-base">{item.name}</h3>
                      <span className="font-bold text-white">${item.price.toFixed(2)}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{item.description}</p>
                  </div>
                </div>
              ))}
              
              <div className="p-4 bg-background-dark/50 flex justify-between items-center">
                <div className="text-sm text-slate-400">Total Meal Cost: <span className="text-white font-bold">$18.00</span></div>
                <div className="flex items-center gap-2 bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/20">
                  <span className="text-primary text-sm font-bold">+$3.00 Remaining</span>
                </div>
              </div>
            </div>
          </section>

          {/* Location & Additional Info */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 px-1">
              <MapPin className="size-5 text-primary" />
              <h2 className="text-lg font-bold tracking-tight">Location</h2>
            </div>
            
            <div className="bg-surface-dark rounded-xl p-4 border border-white/5 space-y-4">
              <RestaurantMap 
                lat={restaurant.lat} 
                lng={restaurant.lng} 
                name={restaurant.name} 
                address={restaurant.address} 
              />
              <p className="text-sm text-slate-300">{restaurant.address}</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-surface-dark p-4 rounded-xl border border-white/5 flex flex-col items-start gap-2">
                <Clock className="size-5 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wider font-bold">Open Today</p>
                  <p className="text-white text-sm font-medium">{restaurant.openHours}</p>
                </div>
              </div>
              <div className="bg-surface-dark p-4 rounded-xl border border-white/5 flex flex-col items-start gap-2">
                <Phone className="size-5 text-slate-400" />
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wider font-bold">Contact</p>
                  <p className="text-white text-sm font-medium">{restaurant.contact}</p>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="fixed bottom-16 left-0 right-0 p-4 bg-background-dark/90 backdrop-blur-lg border-t border-white/10 z-50 max-w-md mx-auto">
          <div className="flex gap-4">
            <button className="flex-1 h-12 rounded-lg bg-surface-dark border border-white/10 text-white font-bold flex items-center justify-center gap-2 hover:bg-white/5 transition-colors active:scale-95">
              <MapPin className="size-5" />
              Get Directions
            </button>
            <button className="flex-1 h-12 rounded-lg bg-primary text-background-dark font-bold flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors shadow-[0_0_15px_rgba(19,236,91,0.3)] active:scale-95">
              <PhoneCall className="size-5" />
              Call to Book
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Render Gavas style
  return (
    <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100 antialiased selection:bg-primary selection:text-black max-w-md mx-auto">
      <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-24">
        {/* Header */}
        <div className="fixed top-0 z-50 flex w-full max-w-md items-center justify-between bg-background-dark/90 backdrop-blur-md p-4 pb-2 transition-all">
          <Link href="/" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer">
            <ArrowLeft className="text-white size-6" />
          </Link>
          <h2 className="text-white text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center truncate px-4">{restaurant.name}</h2>
          <div className="flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer">
            <Share className="text-white size-5" />
          </div>
        </div>
        
        <div className="h-16"></div>

        {/* Hero Section */}
        <div className="relative w-full h-64 overflow-hidden rounded-b-2xl mb-4">
          <div className="absolute inset-0 bg-gradient-to-t from-background-dark to-transparent z-10"></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={`Outdoor dining area at ${restaurant.name}`} className="w-full h-full object-cover" src={restaurant.image}/>
          <div className="absolute bottom-4 left-4 right-4 z-20 flex justify-between items-end">
            <div>
              <h1 className="text-white text-3xl font-bold leading-tight drop-shadow-md">{restaurant.name}</h1>
              <div className="flex items-center gap-1 mt-1 text-slate-200 text-sm">
                <span>{restaurant.location} • {restaurant.priceLevel}</span>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <div className="bg-primary text-background-dark font-bold px-3 py-1 rounded-full text-sm flex items-center gap-1">
                <span>{restaurant.rating}</span>
                <Star className="size-4 fill-current" />
              </div>
              <span className="text-xs text-slate-300 mt-1">{restaurant.reviews} reviews</span>
            </div>
          </div>
        </div>

        {/* Vibe Meter Section */}
        <div className="px-4 mb-6">
          <div className="bg-surface-dark rounded-xl p-4 border border-white/5 flex items-center gap-4">
            <div className="relative size-16 flex items-center justify-center">
              <svg className="size-full -rotate-90" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
                <path className="text-white/10" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="4"></path>
                <path className="text-primary drop-shadow-[0_0_8px_rgba(19,236,91,0.5)]" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeDasharray="85, 100" strokeLinecap="round" strokeWidth="4"></path>
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <Music className="text-primary size-6" />
              </div>
            </div>
            <div className="flex-1">
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-white font-bold text-lg">Vibe Check</h3>
                <span className="text-primary font-bold">{restaurant.vibe}</span>
              </div>
              <p className="text-slate-400 text-sm leading-tight">{restaurant.vibeDescription}</p>
            </div>
          </div>
        </div>

        {/* Budget Calculator */}
        <div className="px-4 mb-8">
          <h3 className="text-white text-lg font-bold mb-3 flex items-center gap-2">
            <Wallet className="text-primary size-5" />
            Can I Afford It?
          </h3>
          <div className="bg-surface-dark rounded-xl p-5 border border-white/5 shadow-lg">
            <div className="flex justify-between items-center mb-4">
              <span className="text-slate-300">My Budget</span>
              <div className="flex items-center bg-background-dark rounded-lg px-3 py-1 border border-white/10">
                <span className="text-slate-400 mr-1">$</span>
                <input className="bg-transparent text-right text-white font-bold w-16 focus:outline-none border-none p-0 focus:ring-0 appearance-none" placeholder="0" type="number" defaultValue="25.00"/>
              </div>
            </div>
            <div className="flex justify-between items-center mb-4 pb-4 border-b border-white/10">
              <div className="flex flex-col">
                <span className="text-slate-300">Est. Taxi</span>
                <span className="text-xs text-slate-500">CBD to Avondale</span>
              </div>
              <span className="text-red-400 font-medium">-$4.00</span>
            </div>
            <div className="flex justify-between items-end mb-2">
              <div className="flex flex-col">
                <span className="text-slate-400 text-sm">Eating Money</span>
                <span className="text-3xl font-display font-bold text-white">$21.00</span>
              </div>
              <div className="bg-primary/20 text-primary px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                Sufficient
              </div>
            </div>
            <div className="h-3 w-full bg-background-dark rounded-full overflow-hidden flex mb-2">
              <div className="bg-red-900/50 h-full" style={{width: '16%'}}></div>
              <div className="bg-primary h-full shadow-[0_0_15px_rgba(19,236,91,0.6)]" style={{width: '84%'}}></div>
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 font-medium uppercase tracking-wider">
              <span>Transport</span>
              <span>Food & Drink</span>
            </div>
          </div>
        </div>

        {/* Affordable Menu Highlights */}
        <div className="mb-8 pl-4">
          <div className="flex items-center justify-between pr-4 mb-3">
            <h3 className="text-white text-lg font-bold">What fits your $21?</h3>
            <button className="text-primary text-sm font-medium">See Full Menu</button>
          </div>
          <div className="flex overflow-x-auto gap-4 no-scrollbar pb-4 pr-4" style={{scrollbarWidth: 'none', msOverflowStyle: 'none'}}>
            {restaurant.menuHighlights.map((item: any, index: number) => (
              <div key={index} className="min-w-[160px] bg-surface-dark rounded-xl overflow-hidden border border-white/5 flex flex-col group">
                <div className="h-28 w-full bg-cover bg-center relative" style={{backgroundImage: `url('${item.image}')`}}>
                  <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-sm text-primary font-bold text-xs px-2 py-1 rounded">
                    ${item.price.toFixed(2)}
                  </div>
                </div>
                <div className="p-3 flex-1 flex flex-col">
                  <h4 className="text-white text-sm font-bold leading-tight mb-1">{item.name}</h4>
                  <p className="text-slate-400 text-xs mb-3 line-clamp-2">{item.description}</p>
                  <div className="mt-auto pt-2 border-t border-white/5 flex items-center justify-between">
                    <span className="text-[10px] text-slate-500">{item.type}</span>
                    <div className="size-6 rounded-full bg-primary flex items-center justify-center text-black">
                      <Plus className="size-4" />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Reviews Snapshot */}
        <div className="px-4 mb-8">
          <h3 className="text-white text-lg font-bold mb-3">What locals say</h3>
          <div className="bg-surface-dark rounded-xl p-4 border border-white/5 space-y-4">
            <div className="flex gap-3 items-start">
              <div className="size-8 rounded-full bg-indigo-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
                TK
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-white font-bold text-sm">Tafadzwa K.</span>
                  <span className="text-xs text-slate-500">• 2 days ago</span>
                </div>
                <div className="flex text-primary mb-1">
                  <Star className="size-3.5 fill-current" />
                  <Star className="size-3.5 fill-current" />
                  <Star className="size-3.5 fill-current" />
                  <Star className="size-3.5 fill-current" />
                  <Star className="size-3.5 fill-current" />
                </div>
                <p className="text-slate-300 text-sm">&quot;The vibe on Sundays is unmatched! Prices are fair if you stick to the sadza dishes.&quot;</p>
              </div>
            </div>
            <div className="h-px bg-white/5 w-full"></div>
            <div className="grid grid-cols-[20px_1fr_30px] items-center gap-y-2 text-xs">
              <span className="text-white">5</span>
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-primary w-[75%]"></div>
              </div>
              <span className="text-right text-slate-400">75%</span>
              <span className="text-white">4</span>
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-primary w-[15%]"></div>
              </div>
              <span className="text-right text-slate-400">15%</span>
            </div>
            <button className="w-full mt-2 py-2 text-center text-primary text-sm font-medium border border-primary/20 rounded-lg hover:bg-primary/5 transition-colors">
              Read all {restaurant.reviews} reviews
            </button>
          </div>
        </div>

        {/* Location */}
        <div className="px-4 mb-8">
          <h3 className="text-white text-lg font-bold mb-3 flex items-center gap-2">
            <MapPin className="text-primary size-5" />
            Location
          </h3>
          <div className="bg-surface-dark rounded-xl p-4 border border-white/5 space-y-4">
            <RestaurantMap 
              lat={restaurant.lat} 
              lng={restaurant.lng} 
              name={restaurant.name} 
              address={restaurant.address} 
            />
            <p className="text-sm text-slate-300">{restaurant.address}</p>
          </div>
        </div>

        {/* Sticky Floating Action Button Container */}
        <div className="fixed bottom-20 left-0 right-0 flex justify-center z-40 px-4 pointer-events-none">
          <Link href="/scan/capture" className="pointer-events-auto shadow-[0_8px_30px_rgba(19,236,91,0.3)] bg-primary hover:bg-[#0fd951] text-background-dark font-display font-bold text-base px-6 py-4 rounded-full flex items-center gap-2 transition-all active:scale-95 w-full max-w-sm justify-center">
            <ScanLine className="size-5" />
            Scan Menu with AI
          </Link>
        </div>
      </div>
    </div>
  );
}
