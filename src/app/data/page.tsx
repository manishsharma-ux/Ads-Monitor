'use client';
import { ViewTransition } from 'react';
import { DataSettings } from '@/components/DataSettings';
import { Loading } from '@/components/ui';
import { useEngine } from '@/lib/store';

export default function Page() {
  const { status } = useEngine();
  return status === 'booting' ? <Loading /> : <ViewTransition enter="page-in" exit="page-out" default="none"><DataSettings /></ViewTransition>;
}
