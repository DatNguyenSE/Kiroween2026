import Link from "next/link";

export function TopBar({ minimal = false }: { minimal?: boolean }) {
  return (
    <header className="topbar">
      <Link className="brand logo" href="/" data-text="Wish & Dread">
        Wish <span>&amp;</span> Dread
      </Link>
      {!minimal && (
        <nav aria-label="Main" style={{ display: "flex", gap: 8 }}>
          <Link className="btn btn-ghost btn-small" href="/demo">
            Judge demo
          </Link>
          <Link className="btn btn-primary btn-small" href="/create">
            Create a card
          </Link>
        </nav>
      )}
    </header>
  );
}
