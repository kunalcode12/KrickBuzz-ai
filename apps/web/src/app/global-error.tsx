'use client';

/** The last safety net, for when the layout itself fails. It cannot rely on any of our styles. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeContent: 'center',
          gap: 16,
          padding: 24,
          textAlign: 'center',
          font: '16px/1.5 system-ui, sans-serif',
          background: '#e6ece8',
          color: '#17181a',
        }}
      >
        <title>Krikbuzz Live</title>
        <h1 style={{ margin: 0, fontSize: 28 }}>Krikbuzz stopped working</h1>
        <p style={{ margin: 0 }}>Sorry about that. Loading it again usually helps.</p>
        <button
          type="button"
          onClick={retry}
          style={{
            justifySelf: 'center',
            padding: '12px 24px',
            border: 0,
            borderRadius: 99,
            background: '#17181a',
            color: '#fff',
            font: 'inherit',
          }}
        >
          Load again
        </button>
      </body>
    </html>
  );
}
