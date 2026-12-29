interface ConflictPromptProps {
  chapterTitle: string;
  onKeepLocal: () => void;
  onLoadCloud: () => void;
  onSaveSnapshot: () => Promise<void>;
}

export function ConflictPrompt({ chapterTitle, onKeepLocal, onLoadCloud, onSaveSnapshot }: ConflictPromptProps) {
  return (
    <div className="offline-conflict" role="alert">
      <div>
        <span className="studio-overline">Cloud conflict</span>
        <strong>Newer cloud changes found for “{chapterTitle}”</strong>
        <p>Your cached draft is preserved. Choose which version should remain.</p>
      </div>
      <div className="offline-conflict-actions">
        <button type="button" onClick={onKeepLocal}>Keep local draft</button>
        <button type="button" onClick={onLoadCloud}>Load cloud version</button>
        <button type="button" onClick={() => void onSaveSnapshot()}>Save cloud as snapshot</button>
      </div>
    </div>
  );
}
