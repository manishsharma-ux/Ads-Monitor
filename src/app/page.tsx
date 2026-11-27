'use client';
import { Gate } from '@/components/Gate';
import { Overview } from '@/components/Overview';

export default function Page() {
  return <Gate>{(m) => <Overview model={m} />}</Gate>;
}
