'use client';
import { ViewTransition } from 'react';
import { Changes } from '@/components/Changes';
import { Gate } from '@/components/Gate';

export default function Page() {
  return <ViewTransition enter="page-in" exit="page-out" default="none"><Gate>{(m) => <Changes model={m} />}</Gate></ViewTransition>;
}
