import { cssVariables } from '@mashaweer/shared';
import '@fontsource-variable/readex-pro/wght.css';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'مشاوير · الإدارة' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <style>{cssVariables()}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}
