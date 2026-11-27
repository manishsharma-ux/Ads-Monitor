'use client';
import { Suspense } from 'react';
import { Gate } from '@/components/Gate';
import { ProductsView } from '@/components/ProductsView';
import { Loading } from '@/components/ui';

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Gate>{(m) => <ProductsView model={m} />}</Gate>
    </Suspense>
  );
}
