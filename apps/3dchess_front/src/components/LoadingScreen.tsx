export default function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-panel">
        <h1 className="loading-title">
          <span className="loading-title-3d">3D</span>
          <span className="loading-title-chess">Chess</span>
        </h1>
        <div className="loading-spinner">
          <span className="loading-dot" />
          <span className="loading-dot" />
          <span className="loading-dot" />
        </div>
        <p className="loading-text">Loading…</p>
      </div>
    </div>
  );
}
