import { Body } from '@mashaweer/mobile';
import { courierTerms } from '@mashaweer/shared';

/** The courier's terms, numbered. */
export function TermsList({ cut, minutes }: { cut: number; minutes: number }) {
  return (
    <>
      {courierTerms(cut, minutes).map((line, i) => (
        <Body key={line}>{`${i + 1}. ${line}`}</Body>
      ))}
    </>
  );
}
