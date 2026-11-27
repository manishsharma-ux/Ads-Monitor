'use client';
import { ViewTransition } from 'react';
import { Budget } from '@/components/Budget';
import { Gate } from '@/components/Gate';

export default function Page() {
  return <ViewTransition enter="page-in" exit="page-out" default="none"><Gate>{(m) => <Budget model={m} />}</Gate></ViewTransition>;
}
