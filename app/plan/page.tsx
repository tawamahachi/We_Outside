'use client';

import { useEffect, useState, Suspense, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  MapPin,
  Star,
  Clock,
  Car,
  UtensilsCrossed,
  Coffee,
  IceCreamCone,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Navigation,
  DollarSign,
} from 'lucide-react';

interface MealSuggestion {
  name: string;
  price: number;
  category: string;
}

interface MealCombo {
  id: string;
  label: string;
  emoji: string;
  meals: MealSuggestion[];
  total: number;
}

interface PlanStop {
  name: string;
  slug: string;
  image: string;
  location: string;
  address: string;
  rating: number;
  vibe: string;
  openHours: string;
  lat: number;
  lng: number;
  costPerPerson: number;
  priceLevel: string;
  mealCombos: MealCombo[];
  mealTotal: number;
  taxiEstimate: number;
}

interface DatePlan {
  id: string;
  label: string;
  emoji: string;
  budget: number;
  vibe: string | null;
  totalSpend: number;
  remaining: number;
  stops: PlanStop[];
  summary: string;
}

function getMealIcon(category: string) {
  const cat = category.toLowerCase();
  if (cat.includes('drink') || cat.includes('beverage') || cat.includes('coffee') || cat.includes('cocktail') || cat.includes('beer') || cat.includes('wine') || cat.includes('juice') || cat.includes('smoothie'))
    return <Coffee className="size-4" />;
  if (cat.includes('dessert') || cat.includes('sweet') || cat.includes('cake') || cat.includes('ice cream'))
    return <IceCreamCone className="size-4" />;
  return <UtensilsCrossed className="size-4" />;
}

function PlanContent() {
  const searchParams = useSearchParams();
  const [plans, setPlans] = useState<DatePlan[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeCombos, setActiveCombos] = useState<Record<string, number>>({}); // stopSlug+index → combo index
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);

  const budget = searchParams.get('budget') || '25';
  const vibe = searchParams.get('vibe');
  const includeTaxi = searchParams.get('includeTaxi') !== 'false';

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        const params = new URLSearchParams({ budget, includeTaxi: String(includeTaxi) });
        if (vibe) params.set('vibe', vibe);
        const res = await fetch(`/api/plan?${params}`);
        if (!res.ok) throw new Error('Failed to generate plans');
        const data: DatePlan[] = await res.json();
        setPlans(data);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Something went wrong');
      } finally {
        setLoading(false);
      }
    };
    fetchPlans();
  }, [budget, vibe, includeTaxi]);

  // Scroll active tab into view
  useEffect(() => {
    if (tabsRef.current) {
      const activeTab = tabsRef.current.children[activeIndex] as HTMLElement | undefined;
      activeTab?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeIndex]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background-dark text-white">
        <div className="relative mb-6">
          <div className="size-16 rounded-full border-4 border-primary/30 border-t-primary animate-spin"></div>
          <Sparkles className="size-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        </div>
        <p className="text-lg font-bold">Building your plans...</p>
        <p className="text-sm text-slate-400 mt-1">Generating multiple options for ${budget}</p>
      </div>
    );
  }

  if (error || plans.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background-dark text-white p-4">
        <h1 className="text-2xl font-bold mb-4">Something went wrong</h1>
        <p className="text-slate-400 mb-6">{error}</p>
        <Link href="/" className="bg-primary text-background-dark px-6 py-2 rounded-full font-bold">Go Back</Link>
      </div>
    );
  }

  const plan = plans[activeIndex];

  // Helper: get selected combo index for a stop
  const getComboIdx = (stopIndex: number) => activeCombos[`${activeIndex}-${stopIndex}`] ?? 0;
  const setComboIdx = (stopIndex: number, comboIdx: number) =>
    setActiveCombos(prev => ({ ...prev, [`${activeIndex}-${stopIndex}`]: comboIdx }));

  // Recalculate totals based on selected combos
  const dynamicStopTotals = plan.stops.map((stop, i) => {
    const combo = stop.mealCombos[getComboIdx(i)] ?? stop.mealCombos[0];
    return combo ? combo.total + stop.taxiEstimate : stop.mealTotal + stop.taxiEstimate;
  });
  const dynamicTotalSpend = dynamicStopTotals.reduce((s, t) => s + t, 0);
  const dynamicRemaining = plan.budget - dynamicTotalSpend;

  return (
    <div className="bg-background-dark font-display text-slate-100 min-h-screen max-w-md mx-auto pb-28 antialiased">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-background-dark/95 backdrop-blur-md border-b border-[#23482f]">
        <div className="px-4 py-3 flex items-center gap-3">
          <Link href="/" className="flex items-center justify-center size-10 rounded-full bg-white/10 hover:bg-white/20 transition-colors">
            <ArrowLeft className="size-5 text-white" />
          </Link>
          <div className="flex-1">
            <h1 className="text-lg font-bold leading-tight">Your Date Plans</h1>
            <p className="text-xs text-slate-400">{vibe ? `${vibe} vibe` : 'All vibes'} &bull; ${budget} budget &bull; {plans.length} option{plans.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex items-center gap-1 bg-primary/20 text-primary px-3 py-1.5 rounded-full text-sm font-bold border border-primary/30">
            <DollarSign className="size-3.5" />
            {dynamicRemaining} left
          </div>
        </div>

        {/* Plan Switcher Tabs */}
        {plans.length > 1 && (
          <div className="relative">
            <div ref={tabsRef} className="flex gap-2 px-4 pb-3 overflow-x-auto scrollbar-hide">
              {plans.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => setActiveIndex(i)}
                  className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-bold transition-all whitespace-nowrap ${
                    i === activeIndex
                      ? 'bg-primary text-background-dark shadow-[0_0_16px_rgba(19,236,91,0.25)]'
                      : 'bg-card-dark text-slate-300 border border-[#23482f] hover:border-primary/40'
                  }`}
                >
                  <span>{p.emoji}</span>
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Plan navigation arrows (prev / next) — mobile friendly */}
      {plans.length > 1 && (
        <div className="px-4 pt-3 flex items-center justify-between">
          <button
            onClick={() => setActiveIndex(i => Math.max(0, i - 1))}
            disabled={activeIndex === 0}
            className="flex items-center gap-1 text-xs font-medium text-slate-400 disabled:opacity-30 hover:text-white transition-colors"
          >
            <ChevronLeft className="size-4" /> Prev plan
          </button>
          <span className="text-xs text-slate-500 font-bold tabular-nums">{activeIndex + 1} / {plans.length}</span>
          <button
            onClick={() => setActiveIndex(i => Math.min(plans.length - 1, i + 1))}
            disabled={activeIndex === plans.length - 1}
            className="flex items-center gap-1 text-xs font-medium text-slate-400 disabled:opacity-30 hover:text-white transition-colors"
          >
            Next plan <ChevronRight className="size-4" />
          </button>
        </div>
      )}

      {/* Summary Card */}
      <div className="px-4 pt-4 pb-2">
        <div className="bg-card-dark rounded-2xl p-5 border border-[#23482f] relative overflow-hidden">
          <div className="absolute -top-8 -right-8 size-28 bg-primary/10 rounded-full blur-3xl"></div>

          <div className="flex items-center gap-2 mb-4">
            <span className="text-xl">{plan.emoji}</span>
            <h2 className="text-base font-bold text-white">{plan.label}</h2>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed mb-5">{plan.summary}</p>

          {/* Budget Bar */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-medium">
              <span className="text-slate-400">Budget Used</span>
              <span className="text-white">${dynamicTotalSpend} / ${plan.budget}</span>
            </div>
            <div className="h-3 w-full bg-background-dark rounded-full overflow-hidden flex">
              {plan.stops.map((stop, i) => {
                const comboTotal = (stop.mealCombos[getComboIdx(i)]?.total ?? stop.mealTotal) + stop.taxiEstimate;
                const stopPercent = plan.budget > 0 ? (comboTotal / plan.budget) * 100 : 0;
                const colors = ['bg-primary', 'bg-emerald-400', 'bg-teal-400'];
                return (
                  <div
                    key={stop.slug + i}
                    className={`${colors[i % colors.length]} h-full transition-all duration-700`}
                    style={{ width: `${stopPercent}%` }}
                  ></div>
                );
              })}
            </div>
            <div className="flex justify-between text-[10px] uppercase tracking-wider font-medium">
              <span className="text-slate-500">{plan.stops.length} stop{plan.stops.length !== 1 ? 's' : ''}</span>
              <span className={dynamicRemaining >= 0 ? 'text-primary' : 'text-red-400'}>
                ${dynamicRemaining} remaining
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Stops */}
      <div className="px-4 mt-4 space-y-4">
        {plan.stops.length === 0 ? (
          <div className="text-center py-16">
            <div className="size-20 mx-auto bg-card-dark rounded-full flex items-center justify-center mb-4 border border-[#23482f]">
              <MapPin className="size-8 text-slate-500" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">No spots found</h3>
            <p className="text-slate-400 text-sm mb-6 max-w-[260px] mx-auto">
              Try increasing your budget or picking a different vibe to see more options.
            </p>
            <Link href="/" className="inline-flex items-center gap-2 bg-primary text-background-dark px-6 py-3 rounded-xl font-bold active:scale-95 transition-transform">
              Adjust Filters
            </Link>
          </div>
        ) : (
          plan.stops.map((stop, index) => (
            <div key={stop.slug + index} className="relative">
              {/* Timeline connector */}
              {index < plan.stops.length - 1 && (
                <div className="absolute left-6 top-full w-0.5 h-4 bg-[#23482f] z-0"></div>
              )}

              {/* Stop number badge */}
              <div className="flex items-center gap-2 mb-2">
                <div className="size-8 rounded-full bg-primary flex items-center justify-center text-background-dark font-extrabold text-sm shrink-0 shadow-[0_0_12px_rgba(19,236,91,0.3)]">
                  {index + 1}
                </div>
                <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">
                  {index === 0 ? 'Start here' : index === plan.stops.length - 1 ? 'Final stop' : 'Then head to'}
                </span>
              </div>

              {/* Stop Card */}
              <div className="bg-card-dark rounded-2xl border border-[#23482f] overflow-hidden">
                {/* Restaurant Header */}
                <div className="relative h-36 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={stop.name}
                    src={stop.image}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-card-dark via-card-dark/30 to-transparent"></div>
                  <div className="absolute top-3 right-3 bg-background-dark/80 backdrop-blur-sm px-2 py-1 rounded-md text-xs font-bold text-primary border border-primary/20">
                    {stop.priceLevel}
                  </div>
                  <div className="absolute bottom-3 left-4 right-4">
                    <h3 className="text-xl font-bold text-white drop-shadow-md">{stop.name}</h3>
                    <div className="flex items-center gap-2 text-xs text-slate-300 mt-0.5">
                      <span className="flex items-center gap-0.5 text-yellow-400 font-bold">
                        <Star className="size-3 fill-current" /> {stop.rating}
                      </span>
                      <span>&bull;</span>
                      <span>{stop.vibe}</span>
                    </div>
                  </div>
                </div>

                {/* Info chips */}
                <div className="flex gap-2 px-4 pt-3 flex-wrap">
                  <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-background-dark px-2.5 py-1.5 rounded-lg">
                    <Clock className="size-3 text-slate-400" />
                    <span>{stop.openHours}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-300 bg-background-dark px-2.5 py-1.5 rounded-lg">
                    <MapPin className="size-3 text-slate-400" />
                    <span className="truncate max-w-[140px]">{stop.location}</span>
                  </div>
                </div>

                {/* Meal Combos */}
                <div className="px-4 pt-4 pb-1">
                  <div className="flex items-center gap-1.5 mb-3">
                    <UtensilsCrossed className="size-4 text-primary" />
                    <h4 className="text-sm font-bold text-white">What to order</h4>
                    {stop.mealCombos.length > 1 && (
                      <span className="ml-auto text-[10px] text-slate-500 uppercase tracking-wider">
                        {stop.mealCombos.length} combos
                      </span>
                    )}
                  </div>

                  {/* Combo selector pills */}
                  {stop.mealCombos.length > 1 && (
                    <div className="flex gap-1.5 mb-3 overflow-x-auto scrollbar-hide pb-1 -mx-1 px-1">
                      {stop.mealCombos.map((combo, ci) => (
                        <button
                          key={combo.id}
                          onClick={() => setComboIdx(index, ci)}
                          className={`shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                            ci === getComboIdx(index)
                              ? 'bg-primary/20 text-primary border border-primary/40'
                              : 'bg-background-dark text-slate-400 border border-transparent hover:text-slate-200'
                          }`}
                        >
                          <span>{combo.emoji}</span>
                          <span>{combo.label}</span>
                          <span className="text-[10px] opacity-70">${combo.total.toFixed(0)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Active combo meals */}
                  {(() => {
                    const activeCombo = stop.mealCombos[getComboIdx(index)] ?? stop.mealCombos[0];
                    if (!activeCombo) return null;
                    return (
                      <div className="space-y-2">
                        {activeCombo.meals.map((meal, mi) => (
                          <div
                            key={mi}
                            className="flex items-center gap-3 bg-background-dark rounded-xl px-3 py-2.5"
                          >
                            <div className="size-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0">
                              {getMealIcon(meal.category)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-white truncate">{meal.name}</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-wider">{meal.category}</p>
                            </div>
                            <span className="text-sm font-bold text-primary shrink-0">${meal.price.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Stop cost breakdown */}
                {(() => {
                  const activeCombo = stop.mealCombos[getComboIdx(index)] ?? stop.mealCombos[0];
                  const foodTotal = activeCombo ? activeCombo.total : stop.mealTotal;
                  return (
                    <div className="mx-4 mt-3 mb-4 pt-3 border-t border-[#23482f] flex items-center justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <UtensilsCrossed className="size-3" />
                          <span>Food: ${foodTotal.toFixed(2)}</span>
                        </div>
                        {stop.taxiEstimate > 0 && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-400">
                            <Car className="size-3" />
                            <span>Taxi: ${stop.taxiEstimate.toFixed(2)}</span>
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-extrabold text-white">${(foodTotal + stop.taxiEstimate).toFixed(2)}</p>
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider">This stop</p>
                      </div>
                    </div>
                  );
                })()}

                {/* View full menu link */}
                <Link
                  href={`/restaurant/${stop.slug}`}
                  className="flex items-center justify-between px-4 py-3 bg-surface-dark border-t border-[#23482f] group hover:bg-primary/5 transition-colors"
                >
                  <span className="text-sm font-medium text-slate-300 group-hover:text-white transition-colors">View full menu & details</span>
                  <ChevronRight className="size-4 text-slate-500 group-hover:text-primary transition-colors" />
                </Link>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Floating Action */}
      {plan.stops.length > 0 && (
        <div className="fixed bottom-20 left-0 right-0 flex justify-center z-40 px-4 pointer-events-none">
          <Link
            href={`/restaurant/${plan.stops[0].slug}`}
            className="pointer-events-auto shadow-[0_8px_30px_rgba(19,236,91,0.3)] bg-primary hover:bg-[#0fd951] text-background-dark font-display font-bold text-base px-6 py-4 rounded-full flex items-center gap-2 transition-all active:scale-95 w-full max-w-sm justify-center"
          >
            <Navigation className="size-5" />
            Let&apos;s Go to {plan.stops[0].name}
          </Link>
        </div>
      )}
    </div>
  );
}

export default function PlanPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-background-dark text-white">
        <p>Loading...</p>
      </div>
    }>
      <PlanContent />
    </Suspense>
  );
}
