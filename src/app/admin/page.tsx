'use client';

import { useRouter } from 'next/navigation';
import AdminModal from '@/components/portfolio/AdminModal';

export default function AdminPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      <AdminModal isOpen={true} onClose={() => router.push('/classic')} />
    </div>
  );
}
