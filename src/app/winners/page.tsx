'use client';
import { ViewTransition } from 'react';
import { Gate } from '@/components/Gate';
import { Winners } from '@/components/Winners';

export default function Page() {
  return <ViewTransition enter="page-in" exit="page-out" default="none"><Gate>{(m) => <Winners model={m} />}</Gate></ViewTransition>;
}
