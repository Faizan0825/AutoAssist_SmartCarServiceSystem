import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AUTO ASSIST SMART CAR SERVICE SYSTEM',
  description: 'Smart car diagnosis, mechanic bidding, real-time bay tracking, and 24/7 roadside assistance across Pakistan.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className="antialiased bg-slate-50 text-slate-900 min-h-screen">
        {children}
      </body>
    </html>
  );
}
