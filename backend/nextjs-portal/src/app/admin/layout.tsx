import type { Metadata } from 'next';
import { AdminFrame } from '@/components/admin/AdminFrame';

export const metadata: Metadata = { title: 'AutoAssist admin', robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminFrame>{children}</AdminFrame>;
}
