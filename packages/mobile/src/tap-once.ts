type Tap = { notification: { request: { identifier: string; content: { data?: Record<string, unknown> | null } } } };

/** A press that opens the app is reported twice, as the last one and as a new one: passes on the data of each press once. */
export function tapOnce(onTap: (data: Record<string, unknown>) => void) {
  let last: string | null = null;
  return (tap: Tap | null) => {
    if (!tap) return;
    const { identifier, content } = tap.notification.request;
    if (identifier === last) return;
    last = identifier;
    onTap(content.data ?? {});
  };
}
