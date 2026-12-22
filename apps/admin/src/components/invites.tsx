import type { Network } from '@/lib/data';
import { ConfirmDelete } from './confirm-delete';
import { Phone, ZoneSign } from './ui';

/** The accounts an admin added that nobody has signed in to yet. */
export function Invites({ invites, note }: { invites: Network['invites']; note: string }) {
  if (!invites.length) return null;
  return (
    <section className="panel" id="waiting" aria-labelledby="waiting-h">
      <h2 id="waiting-h">
        مستنيين أول دخول <span className="count">{invites.length}</span>
      </h2>
      <p className="muted panel-note">{note}</p>
      <ul className="ledger">
        {invites.map((i) => (
          <li key={i.id}>
            <strong>{i.name}</strong>
            <Phone value={i.phone} />
            <ZoneSign name={i.zones?.name} />
            <ConfirmDelete kind="invite" id={i.id} what={i.name} />
          </li>
        ))}
      </ul>
    </section>
  );
}
