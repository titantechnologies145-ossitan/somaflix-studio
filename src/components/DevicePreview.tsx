interface DevicePreviewProps {
  compact?: boolean;
}

export function DevicePreview({ compact = false }: DevicePreviewProps) {
  return (
    <div className={`device-preview ${compact ? 'compact' : ''}`}>
      <div className="device-switcher" role="group" aria-label="Preview device">
        <button className="active" type="button">Phone</button>
        <button type="button">Tablet</button>
        <button type="button">E-reader</button>
      </div>
      <div className="device-frame phone-frame">
        <div className="device-speaker" />
        <div className="device-screen">
          <span className="device-kicker">SomaFlix</span>
          <h3>The first spark</h3>
          <div className="device-rule" />
          <p>Every meaningful story starts quietly. Before the world notices, there is only an idea and the courage to follow it.</p>
          <p>That first spark is easy to dismiss. It is also where everything begins.</p>
          <span className="device-page-number">1</span>
        </div>
      </div>
      {!compact && <p className="device-preview-hint">Preview updates as you write.</p>}
    </div>
  );
}
