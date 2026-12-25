import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccountForm } from '@/components/account-form';
import { LoadError, PageHeader } from '@/components/ui';
import { loadCourier, loadLoginEmail, loadZones } from '@/lib/data';

export default async function EditCourierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { courier: x, error } = await loadCourier(id);
  if (error) return <LoadError show />;
  if (!x?.profiles?.phone) notFound();
  const name = x.profiles?.full_name || 'من غير اسم';
  const email = await loadLoginEmail(x.profiles.phone);
  return (
    <>
      <p className="crumbs">
        <Link href="/couriers">الطيارين</Link> / <Link href={`/couriers/${id}`}>{name}</Link> / تعديل
      </p>
      <PageHeader title={`تعديل ${name}`} />
      <section className="panel" aria-label="البيانات">
        <AccountForm role="courier" zones={await loadZones()} start={{ id, name: x.profiles?.full_name ?? '', phone: x.profiles?.phone ?? '', zone: x.zone_id, plate: x.plate_number, email }} />
      </section>
    </>
  );
}
