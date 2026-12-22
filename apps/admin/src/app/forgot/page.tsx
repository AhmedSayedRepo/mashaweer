import Link from 'next/link';
import { ForgotForm } from './form';

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return (
    <main className="center-screen">
      <div className="sign-plaque sign-plaque-lg">
        <span className="sign-word">مشاوير</span>
      </div>
      <ForgotForm expired={!!expired} />
      <Link href="/login">رجوع للدخول</Link>
    </main>
  );
}
