import Link from 'next/link';
import { ArrowLeft, Share, Music, Wallet, Plus, Star, ScanLine } from 'lucide-react';

export default function GavasRestaurant() {
  return (
    <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100 antialiased selection:bg-primary selection:text-black max-w-md mx-auto">
      <div className="relative flex h-full min-h-screen w-full flex-col overflow-x-hidden pb-24">
        {/* Header */}
        <div className="fixed top-0 z-50 flex w-full max-w-md items-center justify-between bg-background-dark/90 backdrop-blur-md p-4 pb-2 transition-all">
          <Link href="/" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer">
            <ArrowLeft className="text-white size-6" />
          </Link>
          <h2 className="text-white text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center truncate px-4">Gava&apos;s Restaurant</h2>
          <div className="flex size-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 cursor-pointer">
            <Share className="text-white size-5" />
          </div>
        </div>
        
        <div className="h-16"></div>

        {/* Hero Section */}
        <div className="relative w-full h-64 overflow-hidden rounded-b-2xl mb-4">
          <div className="absolute inset-0 bg-gradient-to-t from-background-dark to-transparent z-10"></div>
          <img alt="Outdoor dining area at Gava's with string lights" className="w-full h-full object-cover" src="https://lh3.googleusercontent.com/aida-public/AB6AXuA7DJIlxOL4IgnFcJLBTIJejlpWbad8l5_9iLOsMMXuj7NQhX5K47Bv6LHkCi5uI16MhX9yl-GrruR-wMgd-Mzn3iuveJqGnWKrlU2E6uIvaJewDclyJuiezQoFYRhfv873BxbcZHAthX1RDxIhjSvUfBOQd_mnVrVt6ukbnUC-B_ODUbs6jq_YXWAsAMvM_CkUtHbcerq2zYbPbyTrX6vUm3n12h1-DRtjVOHU_XtUlFgGG1ymddZv70GMNEWDXr2txCd_dTcO5-Ui"/>
          <div className="absolute bottom-4 left-4 right-4 z-20 flex justify-between items-end">
            <div>
              <h1 className="text-white text-3xl font-bold leading-tight drop-shadow-md">Gava&apos;s Restaurant</h1>
              <div className="flex items-center gap-1 mt-1 text-slate-200 text-sm">
                <span>Avondale, Harare • $$</span>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <div className="bg-primary text-background-dark font-bold px-3 py-1 rounded-full text-sm flex items-center gap-1">
                <span>4.8</span>
                <Star className="size-4 fill-current" />
              </div>
              <span className="text-xs text-slate-300 mt-1">1.2k reviews</span>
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
                <span className="text-primary font-bold">85% Lively</span>
              </div>
              <p className="text-slate-400 text-sm leading-tight">Afro-Jazz Sundays with a bustling local crowd. Best for groups.</p>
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
            <div className="min-w-[160px] bg-surface-dark rounded-xl overflow-hidden border border-white/5 flex flex-col group">
              <div className="h-28 w-full bg-cover bg-center relative" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuD3Px4o717_Xyv3yHx1Vcs6x8oAGF1eP78gxk5VQ3H8lKkLgC3-1m7QLmLq2EQeFaww95-KDc5HS8n9fIvYzwq8ur-9keAZoKvcHCEA17pOXVyDiT6A26M4NN2J-u6I08DsiKqS2y8n98fs_IJ4fsL250W9nOslkOxg1S-3Zmb4Af2P5HtAdEgEmi6wPaJ92LFk22WuPv2woYDGdFJilLRoZLOKkNJtOj-C-MDajQ3JBHG57nHEO7bUdMD1za_0L9p5TnujPPieRHu6')"}}>
                <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-sm text-primary font-bold text-xs px-2 py-1 rounded">
                  $8.00
                </div>
              </div>
              <div className="p-3 flex-1 flex flex-col">
                <h4 className="text-white text-sm font-bold leading-tight mb-1">Traditional Beef Stew</h4>
                <p className="text-slate-400 text-xs mb-3 line-clamp-2">Served with sadza and leafy greens.</p>
                <div className="mt-auto pt-2 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">Main</span>
                  <div className="size-6 rounded-full bg-primary flex items-center justify-center text-black">
                    <Plus className="size-4" />
                  </div>
                </div>
              </div>
            </div>
            
            <div className="min-w-[160px] bg-surface-dark rounded-xl overflow-hidden border border-white/5 flex flex-col group">
              <div className="h-28 w-full bg-cover bg-center relative" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuC3gXy-1HWU0Z_u1L5RIn1ZNjQXjS8Q3UOCJuZ1TtqQyPhdF9aVwkqsZI0X5yxM2HXlro54DuSn5zS7XRvM_pRH7jnBdJRZzunal5yNrdlPtn7vylcVTlDlqQNGbP_RCE5VixkXF4epE7exRkrac_9s9JgEAh1mh11iqP_Z8MDjRoppN7LboJZZmkytG2Gz7wjDqnmISqOPfdcDu2uxvyuno4K-oyGk2TUH-hTXid4eqWOO3hsPydYMHQl7LZ9rWhoHjHt-X981TN-u')"}}>
                <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-sm text-primary font-bold text-xs px-2 py-1 rounded">
                  $14.00
                </div>
              </div>
              <div className="p-3 flex-1 flex flex-col">
                <h4 className="text-white text-sm font-bold leading-tight mb-1">Whole Kariba Bream</h4>
                <p className="text-slate-400 text-xs mb-3 line-clamp-2">Grilled to perfection with lemon butter sauce.</p>
                <div className="mt-auto pt-2 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">Main</span>
                  <div className="size-6 rounded-full bg-primary flex items-center justify-center text-black">
                    <Plus className="size-4" />
                  </div>
                </div>
              </div>
            </div>
            
            <div className="min-w-[160px] bg-surface-dark rounded-xl overflow-hidden border border-white/5 flex flex-col group">
              <div className="h-28 w-full bg-cover bg-center relative" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuBhr6GkFPGgg4nX0FvjwnigKkFKewSv-V55arBtFAXPdeDLdC7t-21R8PYPk821yklV_Y-tyQFFBDBZDzNJSiVxCdJaUmsmkcSK0SMY6AcFcp9pLoTw9wGYYdZHKRFKhojq-RhLHi-d4U_Zv25f5ntJNNNrkBNV_S1FLJBznns19nWFP9BZcU_NgDXGQNEQg0Z_JIpYunp6ifC7gIBsnsXjTf0itujRvpSnxixcXtG2furzeRa-sJVHLIEgoD5e7aXjftjwdMXuQUnI')"}}>
                <div className="absolute top-2 right-2 bg-black/70 backdrop-blur-sm text-primary font-bold text-xs px-2 py-1 rounded">
                  $3.00
                </div>
              </div>
              <div className="p-3 flex-1 flex flex-col">
                <h4 className="text-white text-sm font-bold leading-tight mb-1">Zambezi Lager</h4>
                <p className="text-slate-400 text-xs mb-3 line-clamp-2">Ice cold local lager 340ml.</p>
                <div className="mt-auto pt-2 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[10px] text-slate-500">Drink</span>
                  <div className="size-6 rounded-full bg-primary flex items-center justify-center text-black">
                    <Plus className="size-4" />
                  </div>
                </div>
              </div>
            </div>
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
              Read all 1.2k reviews
            </button>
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
