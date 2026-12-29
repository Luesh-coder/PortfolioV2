import { site } from '@/content/site';
import { Chapter } from '../Chapter';
import { Credit } from '../Credit';

export function About() {
  const a = site.about;
  return (
    <Chapter id="about" side="left" label={a.label} title={a.title}>
      <div className="prose rv">
        {a.paragraphs.map((text, i) => <p key={i}>{text}</p>)}
      </div>
      <div className="credit-grid">
        {a.credits.map(c => <Credit key={c.role} role={c.role} name={c.name} size="sm" className="rv" />)}
      </div>
    </Chapter>
  );
}
