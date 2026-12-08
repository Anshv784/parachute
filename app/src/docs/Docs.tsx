import { useEffect, useState } from "react";
import { Wordmark } from "../ui/Logo";
import { link } from "../lib/router";
import { PAGES } from "./pages";
import { DocTitle, OnThisPage, Search } from "./ui";
import "./docs.css";

export default function Docs({ path }: { path: string }) {
  const clean = path.replace(/\/$/, "") || "/docs";
  const i = Math.max(0, PAGES.findIndex((p) => p.href === clean));
  const page = PAGES[i];
  const prev = PAGES[i - 1];
  const next = PAGES[i + 1];
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  const groups = [...new Set(PAGES.map((p) => p.group))];

  useEffect(() => {
    document.title = `${page.title} · Parachute docs`;
    setMenu(false);
    if (location.hash) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "start" }), 50);
  }, [page]);

  return (
    <div className="docs">
      <header className="d-top">
        <a href="/" onClick={(e) => link(e, "/")}>
          <Wordmark />
        </a>
        <span className="d-top-tag">Docs</span>
        <button className="d-search-btn" onClick={() => setSearch(true)}>
          <span>Search the docs</span>
          <kbd>⌘K</kbd>
        </button>
        <nav>
          <a href="/app" onClick={(e) => link(e, "/app")}>
            Markets
          </a>
          <a href="/app/trade" onClick={(e) => link(e, "/app/trade")}>
            Perps
          </a>
          <a className="btn btn-sm" href="/app" onClick={(e) => link(e, "/app")}>
            Launch app
          </a>
        </nav>
      </header>
      <div className="d-grid">
        <aside className="d-side">
          <button className="d-menu" onClick={() => setMenu(!menu)}>
            {page.group} / {page.title} <span>{menu ? "−" : "+"}</span>
          </button>
          <nav className={menu ? "open" : ""}>
            {groups.map((g) => (
              <div key={g} className="d-group">
                <p>{g}</p>
                {PAGES.filter((p) => p.group === g).map((p) => (
                  <a key={p.href} href={p.href} onClick={(e) => link(e, p.href)} className={p.href === page.href ? "on" : ""}>
                    {p.title}
                  </a>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <article className="d-article" key={page.href}>
          <DocTitle eyebrow={page.group} title={page.title} lead={page.lead} />
          {page.body()}
          <div className="d-pagenav">
            {prev ? (
              <a href={prev.href} onClick={(e) => link(e, prev.href)}>
                <span>← Previous</span>
                <b>{prev.title}</b>
              </a>
            ) : (
              <span />
            )}
            {next && (
              <a href={next.href} onClick={(e) => link(e, next.href)} className="next">
                <span>Next →</span>
                <b>{next.title}</b>
              </a>
            )}
          </div>
        </article>
        <aside className="d-right">
          <OnThisPage sections={page.sections} />
        </aside>
      </div>
      <Search pages={PAGES} open={search} setOpen={setSearch} />
    </div>
  );
}
