import Link from 'next/link';
import { AccountForm } from '@/components/account-form';
import { DocImage } from '@/components/doc-image';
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
      {request?.idPhoto && (
        <section className="panel" aria-labelledby="docs-h">
          <h2 id="docs-h">الأوراق اللي بعتها</h2>
          <div className="docs">
            <DocImage title="البطاقة" url={request.idPhoto} />
            <DocImage title="رخصة الموتوسيكل (اختياري)" url={request.licensePhoto ?? null} />
          </div>
        </section>
      )}
      <section className="panel" aria-label="طيار جديد">
        <AccountForm role="courier" zones={zones} request={request} />
      </section>
    </>
  );
}
