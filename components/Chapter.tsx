import type { ReactNode } from 'react';
import { Credit } from './Credit';

/**
 * One chapter of the page. It renders dormant; the ink engine reveals it when its burst goes off.
 * Children marked `rv` land one after another.
 * `side` is where the text sits; the other side is open sky for that chapter's burst.
 */
export function Chapter({ id, side, label, title, children }: {
  id: string; side: 'left' | 'right'; label: string; title: string; children: ReactNode;
}) {
  return (
    <section className={`chapter ${side} dormant`} id={id} aria-labelledby={`t-${id}`}>
      <div className="body clearing">
        <Credit role={label} name={title} size="lg" as="h2" id={`t-${id}`} className="rv" />
        {children}
      </div>
    </section>
  );
}
