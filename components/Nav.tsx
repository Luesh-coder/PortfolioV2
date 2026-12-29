'use client';

import { useEffect, useState } from 'react';
import { site } from '@/content/site';

const THEME_KEY = 'portfolio-theme'; // also read by the boot script in app/layout.tsx

export function Nav() {
  const [dark, setDark] = useState(false);

  // the boot script in layout.tsx may already have applied a saved theme
  useEffect(() => { setDark(document.documentElement.dataset.theme === 'dark'); }, []);

  function toggle() {
    const next = !dark;
    const root = document.documentElement;
    if (next) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    try { localStorage.setItem(THEME_KEY, next ? 'dark' : 'light'); } catch { /* storage unavailable */ }
    setDark(next);
  }

  return (
    <nav className="site-nav" aria-label="Primary">
      <a className="mark credit-name" href="#top">{site.navMark}</a>
      <ul className="credit-role">
        <li className="navlink"><a href="#about">About</a></li>
        <li className="navlink"><a href="#projects">Projects</a></li>
        <li className="navlink"><a href="#stack">Stack</a></li>
        <li className="navlink"><a href="#career-path">Career path</a></li>
        <li className="navlink"><a href="#contact">Contact</a></li>
        <li>
          <button className="theme-btn credit-role" type="button" aria-pressed={dark} onClick={toggle}>
            {dark ? 'Daylight' : 'Nightmode'}
          </button>
        </li>
      </ul>
    </nav>
  );
}
