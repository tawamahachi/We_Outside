import Link from 'next/link';
import { ArrowLeft, Wallet, Car, Clock, ArrowRight } from 'lucide-react';

export default function RouteAmanzi() {
  return (
    <div className="w-full max-w-md bg-background-light dark:bg-background-dark relative flex flex-col h-screen shadow-2xl overflow-hidden mx-auto">
      {/* Header */}
      <div className="absolute top-0 left-0 w-full z-20 pt-safe-top">
        <div className="flex items-center p-4">
          <Link href="/restaurant/amanzi" className="bg-surface-dark/80 backdrop-blur-md text-white flex size-10 items-center justify-center rounded-full hover:bg-[#23482f] transition-colors">
            <ArrowLeft className="size-6" />
          </Link>
          <div className="flex-1 text-center pr-10">
            <h2 className="text-white text-lg font-bold tracking-tight drop-shadow-md">Route to Amanzi</h2>
          </div>
        </div>
      </div>

      {/* Map Section */}
      <div className="relative w-full h-[35vh] shrink-0 bg-[#242f3e] overflow-hidden">
        <div className="absolute inset-0 bg-cover bg-center opacity-80" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuAjPtpuQEuI4D0HA1-IgdAVfQ702biUhIUcTPHdx6zFprJl1lUCjOaaRISs2eJdT_3k9kLZCs6Zq0rpMVjoNK8e7Inu9-DjHjGhVIIEftgbLijntqBt1uDx95SKe3GNBS9dMJy4qxMttTPfte8Fl95U5loBxlTmf_AP20EpWLBpvdRoL0ShmH6v3aePIAPwf4gopzDJBye3Ab172klOnk01Reiqi98_untIH-F4eXntafpv_Y93u3DEEzHbnJTGsMIVKSvhVLP7qpOW')", filter: 'grayscale(20%) invert(85%) hue-rotate(180deg) contrast(120%)'}}>
        </div>
        <svg className="absolute inset-0 w-full h-full pointer-events-none" xmlns="http://www.w3.org/2000/svg">
          <path d="M 120 280 C 150 250, 180 200, 220 150 S 300 100, 320 80" fill="none" stroke="#13ec5b" strokeDasharray="10, 5" strokeLinecap="round" strokeWidth="4"></path>
          <circle className="animate-pulse" cx="120" cy="280" fill="#13ec5b" r="8"></circle>
          <circle cx="320" cy="80" fill="#ffffff" r="8" stroke="#13ec5b" strokeWidth="3"></circle>
        </svg>
        <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-b from-transparent to-background-dark"></div>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 flex flex-col px-5 pb-24 -mt-6 z-10 overflow-y-auto">
        {/* Budget Summary Card */}
        <div className="bg-surface-dark border border-[#23482f] rounded-xl p-4 mb-6 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-slate-400 text-xs font-medium uppercase tracking-wider mb-1">Starting Budget</p>
            <p className="text-3xl font-bold text-white tracking-tight">$25.00</p>
          </div>
          <div className="size-12 rounded-full bg-[#23482f] flex items-center justify-center text-primary">
            <Wallet className="size-6" />
          </div>
        </div>

        <h3 className="text-slate-300 text-sm font-semibold mb-3 px-1">Select Transport</h3>
        
        {/* Transport Options List */}
        <div className="space-y-3">
          {/* Option 1: Hwindi (Selected State) */}
          <label className="group relative flex items-center bg-surface-dark rounded-xl border-2 border-primary p-4 cursor-pointer transition-all shadow-[0_0_15px_rgba(19,236,91,0.15)]">
            <input defaultChecked className="peer sr-only" name="transport" type="radio" value="hwindi"/>
            <div className="flex items-center justify-center rounded-lg bg-[#23482f] shrink-0 size-12 text-primary">
              <Car className="size-6" />
            </div>
            <div className="flex-1 ml-4">
              <div className="flex justify-between items-center mb-0.5">
                <span className="text-white font-bold text-lg">Hwindi</span>
                <span className="text-white font-bold text-lg">$4.50</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> 15 mins</span>
                <span>•</span>
                <span>Fastest</span>
              </div>
              <p className="text-primary text-sm font-medium">Leaves <span className="font-bold">$20.50</span> for food</p>
            </div>
            <div className="absolute right-4 top-4 size-5 rounded-full border-2 border-primary flex items-center justify-center opacity-100">
              <div className="size-2.5 rounded-full bg-primary"></div>
            </div>
          </label>

          {/* Option 2: InDrive */}
          <label className="group relative flex items-center bg-surface-dark rounded-xl border border-[#23482f] hover:border-slate-600 p-4 cursor-pointer transition-all">
            <input className="peer sr-only" name="transport" type="radio" value="indrive"/>
            <div className="flex items-center justify-center rounded-lg bg-[#23482f] shrink-0 size-12 text-slate-300 group-hover:text-white transition-colors">
              <Car className="size-6" />
            </div>
            <div className="flex-1 ml-4">
              <div className="flex justify-between items-center mb-0.5">
                <span className="text-slate-200 font-bold text-lg group-hover:text-white">InDrive</span>
                <span className="text-slate-200 font-bold text-lg group-hover:text-white">$4.00</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> 18 mins</span>
              </div>
              <p className="text-primary/80 text-sm font-medium">Leaves <span className="font-bold">$21.00</span> for food</p>
            </div>
            <div className="absolute right-4 top-4 size-5 rounded-full border-2 border-slate-600 group-hover:border-slate-400 flex items-center justify-center">
              <div className="size-2.5 rounded-full bg-primary opacity-0 peer-checked:opacity-100"></div>
            </div>
          </label>

          {/* Option 3: Local Kombi */}
          <label className="group relative flex items-center bg-surface-dark rounded-xl border border-[#23482f] hover:border-slate-600 p-4 cursor-pointer transition-all">
            <input className="peer sr-only" name="transport" type="radio" value="kombi"/>
            <div className="flex items-center justify-center rounded-lg bg-[#23482f] shrink-0 size-12 text-slate-300 group-hover:text-white transition-colors">
              <Car className="size-6" />
            </div>
            <div className="flex-1 ml-4">
              <div className="flex justify-between items-center mb-0.5">
                <span className="text-slate-200 font-bold text-lg group-hover:text-white">Local Kombi</span>
                <span className="text-primary font-bold text-lg">$1.00</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                <span className="flex items-center gap-1"><Clock className="size-3.5" /> 35 mins</span>
                <span>•</span>
                <span className="text-primary/70">Best Value</span>
              </div>
              <p className="text-primary/80 text-sm font-medium">Leaves <span className="font-bold">$24.00</span> for food</p>
            </div>
            <div className="absolute right-4 top-4 size-5 rounded-full border-2 border-slate-600 group-hover:border-slate-400 flex items-center justify-center">
              <div className="size-2.5 rounded-full bg-primary opacity-0 peer-checked:opacity-100"></div>
            </div>
          </label>
        </div>
      </div>

      {/* Bottom Action Area */}
      <div className="absolute bottom-0 left-0 w-full p-5 bg-background-dark/95 backdrop-blur-sm border-t border-[#23482f] z-30">
        <Link href="/restaurant/amanzi" className="w-full bg-primary hover:bg-[#0fd650] text-background-dark font-bold text-lg py-4 rounded-xl shadow-lg transition-transform active:scale-[0.98] flex items-center justify-center gap-2">
          <span>Confirm Transport</span>
          <ArrowRight className="size-6" />
        </Link>
      </div>
    </div>
  );
}
