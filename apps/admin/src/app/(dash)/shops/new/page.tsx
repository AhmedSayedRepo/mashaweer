import Link from 'next/link';
import { AccountForm } from '@/components/account-form';
import { PageHeader } from '@/components/ui';
import { loadZones } from '@/lib/data';

export default async function NewShopPage() {
  return (
    <>
      <p className="crumbs">
        <Link href="/shops">المحلات</Link> / محل جديد
      </p>
      <PageHeader title="محل جديد" meta="اكتب رقم صاحبه، وأول ما يدخل تطبيق المحل يحدد مكانه على الخريطة ويبدأ." />
      <section className="panel" aria-label="محل جديد">
        <AccountForm role="shop" zones={await loadZones()} />
      </section>
    </>
  );
}
