import { useMemo, useState, type CSSProperties } from 'react';
import { SHAPE_GROUPS, shapeSvgMarkup } from '../editor/shapes';
import type { ShapeDefinition } from '../editor/shapes';

export function ShapePickerPopover({ onSelect, style }: { onSelect: (shape: ShapeDefinition) => void; style?: CSSProperties }) {
  const [query, setQuery] = useState('');
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const groups = useMemo(() => SHAPE_GROUPS.map((group) => ({
    ...group,
    shapes: normalizedQuery
      ? group.shapes.filter((shape) => shape.label.toLocaleLowerCase().includes(normalizedQuery) || group.label.toLocaleLowerCase().includes(normalizedQuery))
      : group.shapes,
  })).filter((group) => group.shapes.length), [normalizedQuery]);

  return (
    <section className="format-popover shape-picker-popover" role="dialog" aria-label="Insert shapes" style={style}>
      <div className="shape-picker-header">
        <strong>Insert Shapes</strong>
        <small>{groups.reduce((total, group) => total + group.shapes.length, 0)} shapes</small>
      </div>
      <label className="shape-picker-search">
        <span aria-hidden="true">⌕</span>
        <input aria-label="Search shapes" placeholder="Search shapes…" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />
      </label>
      <div className="shape-picker-scroll">
        {groups.map((group) => (
          <section className="shape-picker-group" key={group.label} aria-label={group.label}>
            <h3>{group.label}</h3>
            <div className="shape-picker-grid">
              {group.shapes.map((shape) => (
                <button key={shape.id} type="button" aria-label={`Insert ${shape.label}`} title={shape.label} onClick={() => onSelect(shape)}>
                  <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: shapeSvgMarkup(shape.id, { fill: '#ffffff', fillMode: 'none', outline: '#356cff', outlineWidth: 3 }, 36, 26) }} />
                </button>
              ))}
            </div>
          </section>
        ))}
        {!groups.length && <p className="shape-picker-empty">No shapes match “{query}”.</p>}
      </div>
    </section>
  );
}
