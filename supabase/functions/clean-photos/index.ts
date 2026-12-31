// Removes the photos of receipts and transfers that are older than the owner chose to keep them
// (app_settings 'receipt_keep_days'), and the courier papers sent from the website that no request,
// invitation or courier holds any more. Called by the database once a day (pg_net). Calling it by hand
// removes nothing more: the database alone says which files are over.
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  let removed = 0;
  // At most a thousand in one run; the rest go the next day.
  for (let round = 0; round < 10; round++) {
    const { data: names, error } = await db.rpc('expired_photos', { p_limit: 100 });
    if (error) {
      console.error('expired_photos', error.code);
      return new Response('try again', { status: 500 });
    }
    if (!names?.length) break;
    const { data: gone, error: removeError } = await db.storage.from('order-receipts').remove(names);
    if (removeError) {
      console.error('remove', removeError.message);
      return new Response('try again', { status: 500 });
    }
    const { error: forgetError } = await db.rpc('forget_photos', { p_names: names });
    if (forgetError) console.error('forget_photos', forgetError.code);
    removed += gone.length;
    // Nothing went: the same names would come again.
    if (!gone.length) break;
  }
  for (let round = 0; round < 10; round++) {
    const { data: names, error } = await db.rpc('expired_signup_papers', { p_limit: 100 });
    if (error) {
      console.error('expired_signup_papers', error.code);
      break;
    }
    if (!names?.length) break;
    const { data: gone, error: removeError } = await db.storage.from('courier-docs').remove(names);
    if (removeError) {
      console.error('remove papers', removeError.message);
      break;
    }
    removed += gone.length;
    if (!gone.length) break;
  }
  return Response.json({ removed });
});
