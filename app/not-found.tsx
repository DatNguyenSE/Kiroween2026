import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="center-page">
      <div>
        <h1>Nothing is sealed here</h1>
        <p>This page does not exist.</p>
        <Link className="btn btn-ghost" href="/">
          Go to Wish &amp; Dread
        </Link>
      </div>
    </main>
  );
}
