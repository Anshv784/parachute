import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { link, navigate } from "../lib/router";

export type Section = { id: string; title: string };
export type DocPage = { href: string; title: string; group: string; lead: string; sections: Section[]; body: () => ReactNode };

export function DocTitle({ eyebrow, title, lead }: { eyebrow: string; title: string; lead: string }) {
  return (
    <header className="d-title">
      <p className="d-eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="d-lead">{lead}</p>
    </header>
  );
}

export function H2({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="d-h2">
      <a href={`#${id}`}>{children}</a>
    </h2>
  );
}
export const H3 = ({ children }: { children: ReactNode }) => <h3 className="d-h3">{children}</h3>;
export const P = ({ children }: { children: ReactNode }) => <p className="d-p">{children}</p>;
export const C = ({ children }: { children: ReactNode }) => <code className="d-c">{children}</code>;
export const List = ({ children, ordered }: { children: ReactNode; ordered?: boolean }) => (ordered ? <ol className="d-list">{children}</ol> : <ul className="d-list">{children}</ul>);

export function A({ to, children }: { to: string; children: ReactNode }) {
  const ext = to.startsWith("http");
  return (
    <a className="d-a" href={to} target={ext ? "_blank" : undefined} rel={ext ? "noreferrer" : undefined} onClick={ext ? undefined : (e) => link(e, to)}>
      {children}
    </a>
  );
}

export function Code({ children, lang }: { children: string; lang?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="d-code">
      {lang && <div className="d-code-lang">{lang}</div>}
      <pre>
        <code>{children.trim()}</code>
      </pre>
      <button
        type="button"
        aria-label="Copy code"
        className="d-copy"
        onClick={async () => {
          await navigator.clipboard.writeText(children.trim());
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function Callout({ kind = "info", title, children }: { kind?: "info" | "warn" | "ok"; title: string; children: ReactNode }) {
  return (
    <aside className={`d-callout ${kind}`}>
      <span className="d-callout-i" aria-hidden>
        {kind === "warn" ? "!" : kind === "ok" ? "✓" : "i"}
      </span>
      <div>
        <p className="d-callout-t">{title}</p>
        <div className="d-callout-b">{children}</div>
      </div>
    </aside>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="d-table">
      <table>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Figure({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="d-fig">
      <div className="d-fig-body">{children}</div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export function Cards({ items }: { items: { to: string; title: string; text: string }[] }) {
  return (
    <div className="d-cards">
      {items.map((c) => (
        <a key={c.to} href={c.to} onClick={(e) => link(e, c.to)} className="d-card">
          <b>{c.title}</b>
          <span>{c.text}</span>
          <i aria-hidden>→</i>
        </a>
      ))}
    </div>
  );
}

/** Scroll-spy for the right-hand "On this page" list. */
export function OnThisPage({ sections }: { sections: Section[] }) {
  const [on, setOn] = useState(sections[0]?.id);
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (es) => {
        const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setOn(vis[0].target.id);
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections]);
  if (!sections.length) return null;
  return (
    <nav className="d-otp" aria-label="On this page">
      <p>On this page</p>
      {sections.map((s) => (
        <a key={s.id} href={`#${s.id}`} className={on === s.id ? "on" : ""}>
          {s.title}
        </a>
      ))}
    </nav>
  );
}

/** ⌘K search over page titles, leads and section headings. */
export function Search({ pages, open, setOpen }: { pages: DocPage[]; open: boolean; setOpen: (b: boolean) => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const index = useMemo(
    () =>
      pages.flatMap((p) => [
        { to: p.href, title: p.title, sub: p.group, text: `${p.title} ${p.lead}`.toLowerCase() },
        ...p.sections.map((s) => ({ to: `${p.href}#${s.id}`, title: s.title, sub: p.title, text: `${s.title} ${p.title}`.toLowerCase() })),
      ]),
    [pages],
  );
  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return index.filter((x) => !x.to.includes("#"));
    return index.filter((x) => words.every((w) => x.text.includes(w))).slice(0, 12);
  }, [q, index]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [setOpen]);
  useEffect(() => {
    if (open) {
      setQ("");
      setI(0);
      setTimeout(() => input.current?.focus(), 10);
    }
  }, [open]);
  if (!open) return null;
  const go = (to: string) => {
    setOpen(false);
    const [path, hash] = to.split("#");
    navigate(path);
    if (hash) setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  return (
    <div className="d-search-bg" onClick={() => setOpen(false)}>
      <div className="d-search" role="dialog" aria-label="Search the docs" onClick={(e) => e.stopPropagation()}>
        <input
          ref={input}
          autoFocus
          placeholder="Search the docs…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setI(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setI((x) => Math.min(hits.length - 1, x + 1));
            if (e.key === "ArrowUp") setI((x) => Math.max(0, x - 1));
            if (e.key === "Enter" && hits[i]) go(hits[i].to);
          }}
        />
        <div className="d-search-list">
          {hits.map((h, k) => (
            <button key={h.to} className={k === i ? "on" : ""} onMouseEnter={() => setI(k)} onClick={() => go(h.to)}>
              <b>{h.title}</b>
              <span>{h.sub}</span>
            </button>
          ))}
          {!hits.length && <p className="d-search-none">Nothing matches “{q}”.</p>}
        </div>
      </div>
    </div>
  );
}

/** A real screenshot of the app, captioned. Click opens it full size. */
export function Shot({ src, caption }: { src: string; caption: string }) {
  return (
    <figure className="d-shot">
      <a href={src} target="_blank" rel="noreferrer">
        <img src={src} alt={caption} loading="lazy" />
      </a>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
