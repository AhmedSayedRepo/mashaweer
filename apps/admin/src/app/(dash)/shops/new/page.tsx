import Link from 'next/link';
import { AccountForm } from '@/components/account-form';
import { PageHeader } from '@/components/ui';
import { loadSignup, loadZones } from '@/lib/data';

export default async function NewShopPage({ searchParams }: { searchParams: Promise<{ request?: string }> }) {
  const [zones, request] = await Promise.all([loadZones(), searchParams.then((q) => loadSignup(q.request, 'shop'))]);
  return (
    <>
      <p className="crumbs">
        <Link href="/shops">المحلات</Link> / محل جديد
      </p>
      <PageHeader title="محل جديد" meta="اكتب رقم صاحبه، وأول ما يدخل تطبيق المحل يحدد مكانه على الخريطة ويبدأ." />
      <section className="panel" aria-label="محل جديد">
        <AccountForm role="shop" zones={zones} request={request} />
      </section>
    </>
  );
}
