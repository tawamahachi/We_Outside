import Link from 'next/link';
import { Compass, PlusCircle, Car, User, Map } from 'lucide-react';

export function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 w-full bg-card-dark border-t border-[#23482f] pb-safe z-50">
      <div className="flex justify-around items-center px-2 py-3 max-w-md mx-auto">
        <Link href="/" className="flex flex-col items-center gap-1 min-w-[64px] group">
          <Compass className="text-primary group-hover:text-primary transition-colors size-6" />
          <span className="text-[10px] font-medium text-white">Discover</span>
        </Link>
        {/* <Link href="/map/interactive" className="flex flex-col items-center gap-1 min-w-[64px] group">
          <Map className="text-slate-400 group-hover:text-primary transition-colors size-6" />
          <span className="text-[10px] font-medium text-slate-400 group-hover:text-white transition-colors">Map</span>
        </Link> */}
        <Link href="/add-location" className="flex flex-col items-center gap-1 min-w-[64px] group">
          <PlusCircle className="text-slate-400 group-hover:text-primary transition-colors size-6" />
          <span className="text-[10px] font-medium text-slate-400 group-hover:text-white transition-colors">Add Spot</span>
        </Link>
        {/* <Link href="/route/amanzi" className="flex flex-col items-center gap-1 min-w-[64px] group">
          <Car className="text-slate-400 group-hover:text-primary transition-colors size-6" />
          <span className="text-[10px] font-medium text-slate-400 group-hover:text-white transition-colors">Transport</span>
        </Link> */}
        <Link href="/profile" className="flex flex-col items-center gap-1 min-w-[64px] group">
          <User className="text-slate-400 group-hover:text-primary transition-colors size-6" />
          <span className="text-[10px] font-medium text-slate-400 group-hover:text-white transition-colors">Profile</span>
        </Link>
      </div>
      <div className="h-1 w-full"></div>
    </nav>
  );
}
