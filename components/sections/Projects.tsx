import { site } from '@/content/site';
import { Chapter } from '../Chapter';
import { ArrowIcon } from '../Credit';

export function Projects() {
  const p = site.projects;
  return (
    <Chapter id="projects" side="right" label={p.label} title={p.title}>
      <div className="projects">
        {p.items.map(item => (
          <article className="proj rv" key={item.index}>
            <p className="meta">{item.index} — {item.status}</p>
            <h3 className="credit-name md">{item.name}</h3>
            <p className="desc">{item.description}</p>
            <p className="meta">{item.tags.join(' / ')}</p>
            {(item.code || item.demo) && (
              <div className="links">
                {item.code && <a className="link credit-name sm" href={item.code} aria-label={`${item.name} code`}>Code<ArrowIcon /></a>}
                {item.demo && <a className="link credit-name sm" href={item.demo} aria-label={`${item.name} demo`}>Demo<ArrowIcon /></a>}
              </div>
            )}
          </article>
        ))}
      </div>
    </Chapter>
  );
}
