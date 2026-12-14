import type { Metadata } from 'next';
import { AssistantWidget } from '@/components/AssistantWidget';
import { LANGUAGE_BOOT_SCRIPT, LanguageProvider } from '@/lib/i18n';
import './globals.css';

export const metadata: Metadata = {
  title: 'AutoAssist',
  description: 'Send one request, compare offers from mechanics in Pakistan and choose who repairs your car.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANGUAGE_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased bg-slate-50 text-slate-900 min-h-screen">
        <LanguageProvider>
          {children}
          <AssistantWidget />
        </LanguageProvider>
      </body>
    </html>
  );
}
