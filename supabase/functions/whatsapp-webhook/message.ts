/** Whether Meta signed these exact bytes with the app's secret: "sha256=<hex>". */
export async function hasSignature(secret: string, body: string, header: string | null): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/i.exec(header ?? '')?.[1];
  if (!hex) return false;
  const utf8 = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16)), utf8.encode(body));
}

type Hook = { entry?: { changes?: { field?: string; value?: { messages?: { from?: string; type?: string; text?: { body?: string } }[] } }[] }[] };

/** Who wrote what. Someone who hides their number has no `from`, and cannot be recognised by it. */
export function senderTexts(hook: Hook): { from: string; text: string }[] {
  return (hook.entry ?? [])
    .flatMap((e) => e.changes ?? [])
    .filter((c) => c.field === 'messages')
    .flatMap((c) => c.value?.messages ?? [])
    .flatMap((m) => (m.type === 'text' && m.from && m.text?.body ? [{ from: m.from, text: m.text.body }] : []));
}
