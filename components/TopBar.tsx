import Link from "next/link";

interface Props {
  minimal?: boolean;
  /**
   * `wish`: the plain "Wish" wordmark of the Wish landing, for pages a Recipient sees before Open Letter
   * (the judge demo), so the header gives nothing away (8.2, 32.1). `full`: the dripping "Wish & Dread" logo.
   */
  brand?: "full" | "wish";
}

export function TopBar({ minimal = false, brand = "full" }: Props) {
  return (
    <header className="topbar">
      {brand === "wish" ? (
        <Link className="brand-wish" href="/" aria-label="Wish, home">
          Wish
        </Link>
      ) : (
        <Link className="brand logo" href="/" data-text="Wish & Dread">
          Wish <span>&amp;</span> Dread
        </Link>
      )}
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
