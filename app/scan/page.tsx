'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle, Edit2, AlertTriangle, Plus, RotateCcw, Calculator } from 'lucide-react';

interface MenuItem {
  name: string;
  price: number;
  confidence: string;
}

export default function ScanResults() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [image, setImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const storedResults = localStorage.getItem('scanResults');
    const storedImage = localStorage.getItem('scanImage');
    
    if (isMounted) {
      if (storedResults) {
        try {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setItems(JSON.parse(storedResults));
        } catch (e) {
          console.error("Failed to parse scan results", e);
        }
      }
      
      if (storedImage) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setImage(storedImage);
      }
      
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsLoading(false);
    }
    
    return () => {
      isMounted = false;
    };
  }, []);

  if (isLoading) {
    return <div className="min-h-screen bg-background-dark flex items-center justify-center text-white">Loading...</div>;
  }

  return (
    <div className="relative flex h-full min-h-screen w-full flex-col max-w-md mx-auto shadow-2xl overflow-hidden bg-background-light dark:bg-background-dark pb-24">
      {/* Header */}
      <div className="flex items-center px-4 py-4 pt-12 pb-4 justify-between bg-background-light dark:bg-background-dark sticky top-0 z-20 border-b border-slate-200 dark:border-white/10">
        <Link href="/" className="text-slate-900 dark:text-white flex size-10 shrink-0 items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10 rounded-full transition-colors">
          <ArrowLeft className="size-6" />
        </Link>
        <h2 className="text-slate-900 dark:text-white text-lg font-bold leading-tight tracking-[-0.015em] flex-1 text-center pr-10">Scan Results</h2>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto">
        {/* Scanned Image Area */}
        <div className="px-4 py-4 w-full">
          <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-slate-800 shadow-lg border border-slate-700">
            {image ? (
              <img alt="Restaurant Menu" className="w-full h-full object-cover opacity-60" src={image} />
            ) : (
              <img alt="Restaurant Menu" className="w-full h-full object-cover opacity-60" src="https://lh3.googleusercontent.com/aida-public/AB6AXuDg_xqqdli8FhAXVWZ6Ar9mC-euah2O_PO1f4wvndOhb07asrrOqqrXVOuy4go-MG3mG1gL_ChHflRcp85zq-1Y3X7JoQJ9PoSzaiWCis3AVuFaSnouhcOf9ts6I0BKCSqTp7NuJW2pQ7mkbXT888y6gYqeitjNH2U0m9el3hV1TCUBDmgXf1I2n09fXeVy467-nAbb5BGPdLOnygjmIi-1VPiefJDPuaWotDDKNBdAxIroGz3t88FuklDHykrFnoprMTTqyW7uJS2z"/>
            )}
            
            {/* Bounding Boxes Overlay (Simulated) */}
            <div className="absolute top-[25%] left-[10%] w-[60%] h-[8%] border-2 border-primary bg-primary/20 rounded-sm"></div>
            <div className="absolute top-[25%] right-[10%] w-[15%] h-[8%] border-2 border-primary bg-primary/20 rounded-sm"></div>
            <div className="absolute top-[35%] left-[10%] w-[50%] h-[8%] border-2 border-primary bg-primary/20 rounded-sm"></div>
            <div className="absolute top-[35%] right-[10%] w-[15%] h-[8%] border-2 border-primary bg-primary/20 rounded-sm"></div>
            <div className="absolute top-[45%] left-[10%] w-[40%] h-[8%] border-2 border-primary bg-primary/20 rounded-sm"></div>
            <div className="absolute top-[45%] right-[10%] w-[15%] h-[8%] border-2 border-primary bg-primary/20 rounded-sm"></div>
            
            <div className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-xs font-medium text-white flex items-center gap-1 border border-white/10">
              <CheckCircle className="size-4 text-primary" />
              Scan Complete
            </div>
          </div>
        </div>

        {/* List Header */}
        <div className="px-5 pb-2 flex items-center justify-between">
          <h3 className="text-slate-900 dark:text-white text-lg font-bold">Identified Items ({items.length || 4})</h3>
          <button className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-primary transition-colors flex items-center gap-1">
            <Edit2 className="size-4" />
            Edit
          </button>
        </div>

        {/* List Items */}
        <div className="px-4 space-y-3">
          {items.length > 0 ? (
            items.map((item, index) => (
              <div key={index} className={`flex items-center justify-between p-3 bg-white dark:bg-[#1E1E1E] rounded-lg border shadow-sm ${item.confidence === 'Low' ? 'border-yellow-500/30 dark:border-yellow-500/20 relative overflow-hidden' : 'border-slate-200 dark:border-white/5'}`}>
                {item.confidence === 'Low' && <div className="absolute left-0 top-0 bottom-0 w-1 bg-yellow-500"></div>}
                <div className={`flex items-center gap-3 flex-1 ${item.confidence === 'Low' ? 'pl-2' : ''}`}>
                  <input defaultChecked className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 bg-transparent text-primary focus:ring-primary focus:ring-offset-0 focus:ring-offset-transparent" type="checkbox"/>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">{item.name}</span>
                    {item.confidence === 'Low' ? (
                      <span className="text-xs text-yellow-600 dark:text-yellow-500 flex items-center gap-1">
                        <AlertTriangle className="size-3" />
                        Verify Price
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">{item.confidence} Confidence</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-primary">${item.price.toFixed(2)}</span>
                  {item.confidence === 'Low' && (
                    <button className="text-slate-400 hover:text-white">
                      <Edit2 className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <>
              {/* Fallback Items */}
              <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1E1E1E] rounded-lg border border-slate-200 dark:border-white/5 shadow-sm">
                <div className="flex items-center gap-3 flex-1">
                  <input defaultChecked className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 bg-transparent text-primary focus:ring-primary focus:ring-offset-0 focus:ring-offset-transparent" type="checkbox"/>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">Sadza & Beef</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">High Confidence</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-primary">$5.00</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1E1E1E] rounded-lg border border-slate-200 dark:border-white/5 shadow-sm">
                <div className="flex items-center gap-3 flex-1">
                  <input defaultChecked className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 bg-transparent text-primary focus:ring-primary focus:ring-offset-0 focus:ring-offset-transparent" type="checkbox"/>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">Quarter Chicken</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">High Confidence</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-primary">$6.50</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1E1E1E] rounded-lg border border-slate-200 dark:border-white/5 shadow-sm">
                <div className="flex items-center gap-3 flex-1">
                  <input defaultChecked className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 bg-transparent text-primary focus:ring-primary focus:ring-offset-0 focus:ring-offset-transparent" type="checkbox"/>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">Zambezi Lager</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">High Confidence</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-primary">$2.00</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 bg-white dark:bg-[#1E1E1E] rounded-lg border border-yellow-500/30 dark:border-yellow-500/20 shadow-sm relative overflow-hidden">
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-yellow-500"></div>
                <div className="flex items-center gap-3 flex-1 pl-2">
                  <input defaultChecked className="h-5 w-5 rounded border-slate-300 dark:border-slate-600 bg-transparent text-primary focus:ring-primary focus:ring-offset-0 focus:ring-offset-transparent" type="checkbox"/>
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-slate-900 dark:text-white">Coke (Can)</span>
                    <span className="text-xs text-yellow-600 dark:text-yellow-500 flex items-center gap-1">
                      <AlertTriangle className="size-3" />
                      Verify Price
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-primary">$1.00</span>
                  <button className="text-slate-400 hover:text-white">
                    <Edit2 className="size-4" />
                  </button>
                </div>
              </div>
            </>
          )}

          <button className="w-full py-3 mt-2 text-sm font-medium text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-white/5 flex items-center justify-center gap-2 transition-colors">
            <Plus className="size-5" />
            Add Missing Item Manually
          </button>
        </div>

        <div className="px-6 py-4">
          <p className="text-xs text-center text-slate-500 dark:text-slate-400">
            Prices extracted in USD. Tap items to correct if OCR misread.
          </p>
        </div>
      </div>

      {/* Sticky Footer Action Bar */}
      <div className="fixed bottom-16 left-0 w-full bg-background-light dark:bg-background-dark border-t border-slate-200 dark:border-white/10 p-4 pb-6 flex flex-col gap-3 z-20 max-w-md mx-auto right-0">
        <div className="flex gap-3">
          <Link href="/scan/capture" className="flex-1 py-3.5 px-4 rounded-xl font-bold text-slate-900 dark:text-white bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors flex items-center justify-center gap-2">
            <RotateCcw className="size-5" />
            Rescan
          </Link>
          <Link href="/restaurant/gavas" className="flex-[2] py-3.5 px-4 rounded-xl font-bold text-background-dark bg-primary hover:bg-green-400 transition-colors shadow-lg shadow-primary/20 flex items-center justify-center gap-2">
            <Calculator className="size-5" />
            Add to Budget
          </Link>
        </div>
      </div>
    </div>
  );
}
