import { useNavigate, useRouteError } from 'react-router-dom';

export default function RootErrorBoundary() {
  const navigate = useNavigate();
  const error = useRouteError();
  const message = error instanceof Error ? error.message : String(error);

  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1rem',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        color: '#212121',
        background: '#f9f7f4',
        padding: '1rem',
        textAlign: 'center',
      }}
    >
      <h1 style={{ margin: 0 }}>Something went wrong</h1>
      <p style={{ maxWidth: 480, margin: 0, opacity: 0.75 }}>{message}</p>
      <button
        type="button"
        style={{
          padding: '0.6rem 1.2rem',
          borderRadius: 8,
          border: '1px solid #d5d0c8',
          background: '#fff',
          cursor: 'pointer',
        }}
        onClick={() => void navigate('/')}
      >
        Back to menu
      </button>
    </div>
  );
}
