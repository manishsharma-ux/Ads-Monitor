'use client';
import { Gate } from '@/components/Gate';
import { Winners } from '@/components/Winners';

export default function Page() {
  return <Gate>{(m) => <Winners model={m} />}</Gate>;
}
