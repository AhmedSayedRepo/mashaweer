import { requireAdmin } from '@/lib/supabase';

/** Opens the photo of an order's receipt. The address it leads to works for a minute. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, isAdmin } = await requireAdmin();
  const { data } = isAdmin ? await supabase.storage.from('order-receipts').createSignedUrl(`${id}/receipt`, 60) : { data: null };
  if (!data) return new Response('الصورة دي مش موجودة.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(null, { status: 302, headers: { location: data.signedUrl, 'cache-control': 'no-store' } });
}
