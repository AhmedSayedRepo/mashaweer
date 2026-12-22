import Link from 'next/link';
import { AccountForm } from '@/components/account-form';
import { PageHeader } from '@/components/ui';
import { loadSignup, loadZones } from '@/lib/data';

export default async function NewCourierPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  const [zones, request] = await Promise.all([loadZones(), searchParams.then((q) => loadSignup(q.request, 'courier'))]);
  return (
    <>
      <p className="crumbs">
        <Link href="/couriers">الطيارين</Link> / طيار جديد
      </p>
      <PageHeader title="طيار جديد" meta="اكتب رقمه، وأول ما يدخل تطبيق الطيار هيلاقي حسابه جاهز." />
      <section className="panel" aria-label="طيار جديد">
        <AccountForm role="courier" zones={zones} request={request} />
      </section>
    </>
  );
}
