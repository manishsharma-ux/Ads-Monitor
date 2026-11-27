'use client';
import { DataSettings } from '@/components/DataSettings';
import { Loading } from '@/components/ui';
import { useEngine } from '@/lib/store';

export default function Page() {
  const { status } = useEngine();
  return status === 'booting' ? <Loading /> : <DataSettings />;
}
