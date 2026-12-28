import { cssVariables } from '@mashaweer/shared';
import '@fontsource-variable/readex-pro/wght.css';
import type { Metadata } from 'next';
import './globals.css';

/**
 * Night glass when the computer is in dark mode, and by itself from 7 in the evening to 6 in the
 * morning (the same rule as the phone apps: schemeFor). Set before the first paint.
 */
const THEME = `(function(){var d=document.documentElement,q=matchMedia('(prefers-color-scheme: dark)');function set(){var s=localStorage.getItem('mashaweer-scheme'),h=new Date().getHours();d.dataset.theme=s==='light'||s==='dark'?s:q.matches||h>=19||h<6?'dark':'light'}set();q.addEventListener('change',set);document.addEventListener('visibilitychange',set)})()`;

/** The side menu as it was left, or folded on a small computer screen. Set before the first paint. */
const RAIL = `(function(){var s=null;try{s=localStorage.getItem('mashaweer-admin-rail')}catch(e){}document.documentElement.dataset.rail=s==='open'||s==='closed'?s:innerWidth<1100?'closed':'open'})()`;

export const metadata: Metadata = { title: 'مشاوير · الإدارة' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: cssVariables() }} />
        <script dangerouslySetInnerHTML={{ __html: THEME }} />
        <script dangerouslySetInnerHTML={{ __html: RAIL }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
