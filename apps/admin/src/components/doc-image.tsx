/** A courier's paper, from the private bucket: the link lasts minutes. */
export function DocImage({ title, url }: { title: string; url: string | null }) {
  return (
    <figure className="doc">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived Supabase URL */}
          <img src={url} alt={title} />
        </a>
      ) : (
        <div className="doc-empty">مفيش صورة</div>
      )}
      <figcaption>{title}</figcaption>
    </figure>
  );
}
