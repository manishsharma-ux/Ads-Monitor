'use client';
import { ViewTransition } from 'react';
import { Gate } from '@/components/Gate';
import { Overview } from '@/components/Overview';

export default function Page() {
  return <ViewTransition enter="page-in" exit="page-out" default="none"><Gate>{(m) => <Overview model={m} />}</Gate></ViewTransition>;
}
