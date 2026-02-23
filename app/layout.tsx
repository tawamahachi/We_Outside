import type {Metadata} from 'next';
import './globals.css'; // Global styles
import { BottomNav } from '@/components/BottomNav';

export const metadata: Metadata = {
  title: 'Harare Vibe',
  description: 'Pamberi ne enjoyment!',
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-slate-100 min-h-screen flex flex-col overflow-x-hidden antialiased" suppressHydrationWarning>
        {children}
        <BottomNav />
      </body>
    </html>
  );
}
