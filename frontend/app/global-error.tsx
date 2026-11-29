"use client";

/**
 * Last-resort boundary for errors in the root layout itself. It replaces the whole document,
 * so it uses plain markup and inline-free semantic HTML only.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main role="alert" style={{ fontFamily: "system-ui, sans-serif", padding: "4rem 1.5rem", textAlign: "center" }}>
          <h1>OfferTrust hit an unexpected error</h1>
          <p>Your data is safe. Please try again.</p>
          <button type="button" onClick={reset}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
