import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccountForm } from '@/components/account-form';
import { LoadError, PageHeader } from '@/components/ui';
import { loadLoginEmail, loadShop, loadZones } from '@/lib/data';

export default async function EditShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { shop: x, error } = await loadShop(id);
  if (error) return <LoadError show />;
  if (!x?.profiles?.phone) notFound();
  const name = x.name;
  const email = await loadLoginEmail(x.profiles.phone);
  return (
    <>
      <p className="crumbs">
        <Link href="/shops">المحلات</Link> / <Link href={`/shops/${id}`}>{name}</Link> / تعديل
      </p>
      <PageHeader title={`تعديل ${name}`} />
      <section className="panel" aria-label="البيانات">
        <AccountForm role="shop" zones={await loadZones()} start={{ id, name: x.name, phone: x.profiles?.phone ?? '', zone: x.zone_id, category: x.category, address: x.address_text, email }} />
      </section>
    </>
  );
}
