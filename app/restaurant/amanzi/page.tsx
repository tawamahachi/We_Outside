import Link from 'next/link';
import { ArrowLeft, Share, Heart, Wallet, Car, Bot, Clock, Phone, MapPin, PhoneCall } from 'lucide-react';

export default function AmanziRestaurant() {
  return (
    <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100 min-h-screen flex flex-col antialiased selection:bg-primary selection:text-background-dark max-w-md mx-auto">
      {/* Hero Section */}
      <div className="relative w-full h-80 shrink-0">
        <div className="absolute inset-0 bg-cover bg-center" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuDA14XWo9VfOoglwxgFbvYl0_QdBfooHW470YtTDVcTJt-4X3rl3kUqKveiBQ4YeeYkNSQGqx8DRnVyVutDo9bftATKcHgzJzpEK6AlOW5FC1C9MBc19NUNOpEPVsUWjhvmKaYJyH8tACsLhH9TPA8WBOmVDDjgKJIoqvn-VtfpGwTRhXNl9nGTOlKS0kKYJtmZ78QHjT0uXbHicc2bIJIe3ycAyYKloQTZdSBmBmaT6NI_0vpRrrtndAPYQ64KFZNtTFvLc42W5G0L')"}}>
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
            <span className="text-primary text-xs font-bold uppercase tracking-wider">Cozy Vibe</span>
          </div>
          <h1 className="text-3xl font-bold text-white mb-1 leading-tight">Amanzi Restaurant</h1>
          <div className="flex items-center text-slate-300 text-sm gap-2">
            <span className="flex items-center text-yellow-400 font-bold">
              ★ 4.5
            </span>
            <span>•</span>
            <span>Highlands, Harare</span>
            <span>•</span>
            <span className="text-primary font-medium">$$$</span>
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
            
            <div className="p-4 flex gap-4 border-b border-white/5">
              <div className="size-16 rounded-lg bg-cover bg-center shrink-0" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuAub-DyBQqj4nr0DnIDE3Zxm_f4aXZbiShDIRqPdkKZ8FjINuQu3z4jTQYlsGkmVtKMFPBF2L-gCl7WJ5ipsq9cXTXOJT7ySSHmKuBWScDIr55Qo2CiNNJYIPZ-VoHNnKMMnUehWr34lKIAXqjeRp_qUn52g22jNpdYPznIvCDmmsy_biEkpNjHmBZsZuKE4fGqnoy7uNYwSB7V_0EE5K7Ez3CGy4GO6g9ZtIFbDlrPlADZ04gJDuQOdRXjXqg7un2WS8QK95j8fd1i')"}}></div>
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-white text-base">Flame Grilled Chicken & Salad</h3>
                  <span className="font-bold text-white">$15.00</span>
                </div>
                <p className="text-xs text-slate-400 mt-1 line-clamp-2">Succulent quarter chicken marinated in peri-peri sauce served with a fresh garden salad.</p>
              </div>
            </div>
            
            <div className="p-4 flex gap-4 border-b border-white/5">
              <div className="size-16 rounded-lg bg-cover bg-center shrink-0" style={{backgroundImage: "url('https://lh3.googleusercontent.com/aida-public/AB6AXuAseMTNXIvRwcvRlrrvP_Bdqm6w3DUp9pT0mVjO1z1gOCXF6GLO_A3ppiRkD8rF7QVwLsV4lHSSjiOFVB4ClvUlUr-CG1R4UBT8i7VYzISNPGeXoDmOptWqf9k1wnP-74nK8FdYV5XoOu64zJ1wDiBtYgYC2R-sci_TaN1aDGoH6rmUeJ8q5g_Sfn3ubGs_T46jV5iI_Bg0vvzzrHrW0y0Du9R2AU8ZvcwXPTn2TSPXGkH5vd-IDpT3mb7r0Ttui-_oyb4tg5ngIxiv')"}}></div>
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-white text-base">Sparkling Soft Drink</h3>
                  <span className="font-bold text-white">$3.00</span>
                </div>
                <p className="text-xs text-slate-400 mt-1">Choice of Coke, Fanta, or Sprite.</p>
              </div>
            </div>
            
            <div className="p-4 bg-background-dark/50 flex justify-between items-center">
              <div className="text-sm text-slate-400">Total Meal Cost: <span className="text-white font-bold">$18.00</span></div>
              <div className="flex items-center gap-2 bg-primary/10 px-3 py-1.5 rounded-lg border border-primary/20">
                <span className="text-primary text-sm font-bold">+$3.00 Remaining</span>
              </div>
            </div>
          </div>
        </section>

        {/* Additional Info */}
        <section className="grid grid-cols-2 gap-4">
          <div className="bg-surface-dark p-4 rounded-xl border border-white/5 flex flex-col items-start gap-2">
            <Clock className="size-5 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-bold">Open Today</p>
              <p className="text-white text-sm font-medium">10:00 AM - 10:00 PM</p>
            </div>
          </div>
          <div className="bg-surface-dark p-4 rounded-xl border border-white/5 flex flex-col items-start gap-2">
            <Phone className="size-5 text-slate-400" />
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider font-bold">Contact</p>
              <p className="text-white text-sm font-medium">+263 772 123 456</p>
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
