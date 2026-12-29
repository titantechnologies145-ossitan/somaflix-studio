import { useMemo, useState } from 'react';
import type { ImageEdition, StudioMediaAsset } from '../types/studio';

interface MediaAssetGalleryProps {
  assets: StudioMediaAsset[];
  activeChapterId: string;
  canEdit: boolean;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onInsert: (asset: StudioMediaAsset) => void;
  onDelete: (asset: StudioMediaAsset) => Promise<void>;
}

export function MediaAssetGallery({ assets, activeChapterId, canEdit, loading, error, onClose, onRefresh, onInsert, onDelete }: MediaAssetGalleryProps) {
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const visibleAssets = useMemo(() => {
    const query = search.trim().toLowerCase();
    return assets.filter((asset) => !query || `${asset.name} ${asset.references.map((reference) => reference.chapterTitle).join(' ')}`.toLowerCase().includes(query));
  }, [assets, search]);

  const deleteAsset = async (asset: StudioMediaAsset) => {
    if (asset.references.length) return;
    if (!window.confirm(`Delete “${asset.name}” from Studio assets? This cannot be undone.`)) return;
    setBusyId(asset.id);
    try {
      await onDelete(asset);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="media-gallery-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
      <section className="media-gallery" role="dialog" aria-modal="true" aria-labelledby="media-gallery-title">
        <header className="media-gallery-heading">
          <div><span className="studio-overline">Book assets</span><h2 id="media-gallery-title">Media gallery</h2><p>Reuse images already in this manuscript.</p></div>
          <div className="media-gallery-heading-actions"><button type="button" onClick={() => void onRefresh()} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh'}</button><button type="button" onClick={onClose} aria-label="Close media gallery">×</button></div>
        </header>
        <input className="media-gallery-search" aria-label="Search media assets" value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Search assets or chapters…" />
        {error && <p className="media-gallery-error" role="alert">{error}</p>}
        {loading && !assets.length ? <p className="media-gallery-empty">Loading your book assets…</p> : visibleAssets.length ? (
          <div className="media-gallery-grid">
            {visibleAssets.map((asset) => {
              const usedInActiveChapter = asset.references.some((reference) => reference.chapterId === activeChapterId);
              return (
                <article className="media-gallery-card" key={asset.id}>
                  <div className="media-gallery-thumb"><img src={asset.src} alt={asset.name} /></div>
                  <strong title={asset.name}>{asset.name}</strong>
                  <div className="media-gallery-edition-badges" aria-label="Image editions">{(asset.editions?.length ? asset.editions : ['both' as ImageEdition]).map((edition) => <span key={edition}>{edition === 'ebook' ? 'E-Book' : edition === 'print' ? 'Print' : 'Both'}</span>)}</div>
                  <small>{asset.references.length ? `Used in ${asset.references.length} chapter${asset.references.length === 1 ? '' : 's'}` : 'Unused asset'}</small>
                  {asset.references.length > 0 && <span className="media-gallery-references">{asset.references.map((reference) => reference.chapterTitle).join(' · ')}</span>}
                  <div className="media-gallery-card-actions"><button className="media-gallery-insert" type="button" disabled={!canEdit} title={canEdit ? 'Insert into the active chapter' : 'Unlock this chapter to insert media'} onClick={() => onInsert(asset)}>{usedInActiveChapter ? 'Insert again' : 'Insert into chapter'}</button><button className="media-gallery-delete" type="button" disabled={Boolean(asset.references.length) || busyId === asset.id} title={asset.references.length ? 'Referenced assets cannot be deleted' : 'Delete unused asset'} onClick={() => void deleteAsset(asset)}>Delete</button></div>
                </article>
              );
            })}
          </div>
        ) : <p className="media-gallery-empty">No media assets match your search.</p>}
      </section>
    </div>
  );
}
