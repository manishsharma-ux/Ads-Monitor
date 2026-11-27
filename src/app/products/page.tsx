'use client';
import { Suspense, ViewTransition } from 'react';
import { Gate } from '@/components/Gate';
import { ProductsView } from '@/components/ProductsView';
import { Loading } from '@/components/ui';

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <ViewTransition enter="page-in" exit="page-out" default="none"><Gate>{(m) => <ProductsView model={m} />}</Gate></ViewTransition>
    </Suspense>
  );
}
