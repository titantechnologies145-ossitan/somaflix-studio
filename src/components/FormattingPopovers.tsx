import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { FormattingPreferences } from '../lib/formattingPreferences';

export interface FontChoice {
  name: string;
  stack: string;
  source: 'system' | 'web' | 'device';
}

const SYSTEM_FONTS: FontChoice[] = [
  { name: 'Arial', stack: 'Arial, Helvetica, sans-serif', source: 'system' },
  { name: 'Arial Narrow', stack: 'Arial Narrow, Arial, sans-serif', source: 'system' },
  { name: 'Calibri', stack: 'Calibri, Arial, sans-serif', source: 'system' },
  { name: 'Cambria', stack: 'Cambria, Georgia, serif', source: 'system' },
  { name: 'Calibri Light', stack: 'Calibri Light, Calibri, Arial, sans-serif', source: 'system' },
  { name: 'Courier New', stack: 'Courier New, monospace', source: 'system' },
  { name: 'Garamond', stack: 'Garamond, Georgia, serif', source: 'system' },
  { name: 'Georgia', stack: 'Georgia, serif', source: 'system' },
  { name: 'Helvetica', stack: 'Helvetica, Arial, sans-serif', source: 'system' },
  { name: 'Palatino', stack: 'Palatino Linotype, Palatino, serif', source: 'system' },
  { name: 'Times New Roman', stack: 'Times New Roman, Times, serif', source: 'system' },
  { name: 'Trebuchet MS', stack: 'Trebuchet MS, sans-serif', source: 'system' },
  { name: 'Verdana', stack: 'Verdana, sans-serif', source: 'system' },
];

const WEB_FONTS: FontChoice[] = [
  { name: 'DM Sans', stack: 'DM Sans, Arial, sans-serif', source: 'web' },
  { name: 'Inter', stack: 'Inter, Arial, sans-serif', source: 'web' },
  { name: 'Lora', stack: 'Lora, Georgia, serif', source: 'web' },
  { name: 'Libre Baskerville', stack: 'Libre Baskerville, Georgia, serif', source: 'web' },
  { name: 'Merriweather', stack: 'Merriweather, Georgia, serif', source: 'web' },
  { name: 'Nunito Sans', stack: 'Nunito Sans, Arial, sans-serif', source: 'web' },
  { name: 'Playfair Display', stack: 'Playfair Display, Georgia, serif', source: 'web' },
  { name: 'Roboto', stack: 'Roboto, Arial, sans-serif', source: 'web' },
  { name: 'Source Sans 3', stack: 'Source Sans 3, Arial, sans-serif', source: 'web' },
];

const THEME_FONT_PAIRS = [
  { name: 'Office', heading: 'Calibri Light', body: 'Calibri' },
  { name: 'Modern', heading: 'Arial', body: 'Arial' },
  { name: 'Literary', heading: 'Palatino', body: 'Georgia' },
  { name: 'Typewriter', heading: 'Courier New', body: 'Georgia' },
];

const STANDARD_COLORS = [
  { label: 'Dark red', value: '#c00000' }, { label: 'Orange', value: '#ed7d31' }, { label: 'Yellow', value: '#ffc000' },
  { label: 'Green', value: '#70ad47' }, { label: 'Bright green', value: '#00b050' }, { label: 'Cyan', value: '#00b0f0' },
  { label: 'Blue', value: '#4472c4' }, { label: 'Purple', value: '#7030a0' },
];

const THEME_BASES = ['#111827', '#f8fafc', '#7c3aed', '#2563eb', '#059669', '#d97706', '#dc2626', '#db2777', '#0891b2', '#4b5563'];
const THEME_SHADES = [0.82, 0.64, 0.46, 0.28, 0];
const HIGHLIGHTS = [
  { label: 'Yellow', value: '#fff200' }, { label: 'Green', value: '#66bb6a' }, { label: 'Cyan', value: '#00bcd4' },
  { label: 'Magenta', value: '#e91e63' }, { label: 'Blue', value: '#2196f3' }, { label: 'Red', value: '#f44336' },
  { label: 'Dark blue', value: '#1565c0' }, { label: 'Teal', value: '#009688' }, { label: 'Dark green', value: '#2e7d32' },
  { label: 'Purple', value: '#9c27b0' }, { label: 'Maroon', value: '#880e4f' }, { label: 'Olive', value: '#827717' },
  { label: 'Gray', value: '#757575' }, { label: 'Light gray', value: '#e0e0e0' }, { label: 'Black', value: '#212121' },
];

const GRADIENTS = [
  { label: 'Violet to rose', value: 'linear-gradient(90deg, #7c3aed, #ec4899)' },
  { label: 'Ocean', value: 'linear-gradient(90deg, #06b6d4, #2563eb)' },
  { label: 'Sunrise', value: 'linear-gradient(90deg, #f97316, #facc15)' },
  { label: 'Forest', value: 'linear-gradient(90deg, #16a34a, #84cc16)' },
  { label: 'Berry', value: 'linear-gradient(90deg, #9333ea, #e11d48)' },
  { label: 'Silver', value: 'linear-gradient(90deg, #64748b, #e2e8f0)' },
  { label: 'Indigo', value: 'linear-gradient(90deg, #4338ca, #38bdf8)' },
  { label: 'Lagoon', value: 'linear-gradient(90deg, #0f766e, #67e8f9)' },
  { label: 'Apricot', value: 'linear-gradient(90deg, #fb7185, #fdba74)' },
  { label: 'Gold', value: 'linear-gradient(90deg, #a16207, #fde047)' },
  { label: 'Meadow', value: 'linear-gradient(90deg, #166534, #6ee7b7)' },
  { label: 'Lavender', value: 'linear-gradient(90deg, #7e22ce, #c4b5fd)' },
];

function normalizeColor(value: string): string | null {
  const trimmed = value.trim();
  if (/^#[\da-f]{3}$/i.test(trimmed)) return `#${trimmed.slice(1).split('').map((char) => `${char}${char}`).join('')}`.toLowerCase();
  if (/^#[\da-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  const rgb = trimmed.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (!rgb) return null;
  const channels = rgb.slice(1).map(Number);
  if (channels.some((channel) => channel < 0 || channel > 255)) return null;
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function gradientFirstColor(gradient: string) {
  return gradient.match(/#[\da-f]{6}/i)?.[0]?.toLowerCase() ?? '#7c3aed';
}

function loadWebFont(fontName: string) {
  const id = `sf-webfont-${fontName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontName).replace(/%20/g, '+')}:wght@400;500;600;700&display=swap`;
  document.head.append(link);
}

function shadeColor(color: string, amount: number) {
  const normalized = normalizeColor(color) ?? '#777777';
  const channels = [1, 3, 5].map((index) => Number.parseInt(normalized.slice(index, index + 2), 16));
  const shaded = channels.map((channel) => amount >= 0 ? Math.round(channel + (255 - channel) * amount) : Math.round(channel * (1 + amount)));
  return `#${shaded.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function FontPickerPopover({
  currentFont,
  preferences,
  onSelect,
  onTogglePinned,
  onSync,
  style,
}: {
  currentFont: string | null;
  preferences: FormattingPreferences;
  onSelect: (font: FontChoice) => void;
  onTogglePinned: (fontName: string) => void;
  onSync: () => void;
  style?: CSSProperties;
}) {
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>('list');
  const [deviceFonts, setDeviceFonts] = useState<FontChoice[]>([]);
  const [deviceStatus, setDeviceStatus] = useState('');
  const [syncStatus, setSyncStatus] = useState('Saved locally');
  const q = query.trim().toLocaleLowerCase();
  const allFonts = [...SYSTEM_FONTS, ...WEB_FONTS, ...deviceFonts];
  const matching = (font: FontChoice) => !q || font.name.toLocaleLowerCase().includes(q);
  const lookup = (name: string) => allFonts.find((font) => font.name === name) ?? { name, stack: `'${name}', serif`, source: 'device' as const };
  const pinned = preferences.pinnedFonts.map(lookup).filter(matching);
  const recent = preferences.recentFonts.map(lookup).filter(matching);

  useEffect(() => {
    const visibleFonts = q ? WEB_FONTS.filter(matching) : WEB_FONTS.slice(0, 4);
    visibleFonts.forEach((font) => loadWebFont(font.name));
  }, [q]);

  const scanDeviceFonts = async () => {
    const fontWindow = window as unknown as { queryLocalFonts?: () => Promise<Array<{ family: string }>> };
    if (!fontWindow.queryLocalFonts) {
      setDeviceStatus('Local font scanning is not available in this browser.');
      return;
    }
    try {
      const fonts = await fontWindow.queryLocalFonts();
      const unique = [...new Set(fonts.map((font) => font.family).filter((family) => /^[\p{L}\p{N} ._-]{1,64}$/u.test(family)))];
      setDeviceFonts(unique.slice(0, 100).map((name) => ({ name, stack: `'${name.replace(/'/g, '')}', serif`, source: 'device' })));
      setDeviceStatus(`${unique.length} local fonts available on this device.`);
    } catch {
      setDeviceStatus('Font access was not granted. You can keep using the font catalog.');
    }
  };

  const fontButton = (font: FontChoice) => (
    <div className={`font-picker-item ${layout}`} key={`${font.source}-${font.name}`}>
      <button className={`font-choice ${currentFont === font.name ? 'selected' : ''}`} type="button" onMouseEnter={() => font.source === 'web' && loadWebFont(font.name)} onFocus={() => font.source === 'web' && loadWebFont(font.name)} onClick={() => { if (font.source === 'web') loadWebFont(font.name); onSelect(font); }} title={`${font.name} · ${font.source === 'system' ? 'Export-safe system font' : 'Preview only; may not be installed for readers'}`}>
        <span className="font-preview-sample" style={{ fontFamily: font.stack }}>Aa</span>
        <span className="font-choice-copy"><strong>{font.name}</strong><small>{font.source === 'system' ? 'Export-safe' : 'Preview only'}</small></span>
      </button>
      <button className={`font-pin ${preferences.pinnedFonts.includes(font.name) ? 'pinned' : ''}`} type="button" aria-label={`${preferences.pinnedFonts.includes(font.name) ? 'Unpin' : 'Pin'} ${font.name}`} title={`${preferences.pinnedFonts.includes(font.name) ? 'Unpin' : 'Pin'} ${font.name}`} onClick={() => onTogglePinned(font.name)}>{preferences.pinnedFonts.includes(font.name) ? '★' : '☆'}</button>
    </div>
  );

  return (
    <section className="format-popover font-picker-popover" role="dialog" aria-label="Font picker" style={style}>
      <div className="font-picker-topline"><strong>Font picker</strong><div className="font-layout-toggle" role="group" aria-label="Font layout"><button className={layout === 'grid' ? 'active' : ''} type="button" onClick={() => setLayout('grid')}>Grid</button><button className={layout === 'list' ? 'active' : ''} type="button" onClick={() => setLayout('list')}>List</button></div></div>
      <label className="font-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.currentTarget.value)} placeholder="Search font…" aria-label="Search fonts" /></label>
      <div className="font-picker-scroll">
        <section className="font-picker-section"><div className="font-picker-section-heading"><strong>Pinned Fonts</strong><small>Saved on this device</small></div>{pinned.length ? <div className={`font-choice-list ${layout}`}>{pinned.map(fontButton)}</div> : <p className="font-picker-empty">Pin a font from the catalog to keep it here.</p>}</section>
        <section className="font-picker-section"><div className="font-picker-section-heading"><strong>Recently Used Fonts</strong><div className="font-sync"><small>{syncStatus}</small><button type="button" onClick={() => { onSync(); setSyncStatus('Saved just now'); }}>Sync</button></div></div>{recent.length ? <div className={`font-choice-list ${layout}`}>{recent.map(fontButton)}</div> : <p className="font-picker-empty">Your recently used fonts will appear here.</p>}</section>
        <section className="font-picker-section">
          <div className="font-picker-section-heading"><strong>Theme Fonts</strong></div>
          <div className="theme-font-list">
            {THEME_FONT_PAIRS.slice(0, 1).map((pair) => <div className="theme-font-pair theme-font-default" key={pair.name}>
              <button className={currentFont === pair.heading ? 'selected' : ''} type="button" aria-label={`Set heading font to ${pair.heading}`} onClick={() => onSelect(lookup(pair.heading))} title={`Set heading font to ${pair.heading}`}><span style={{ fontFamily: lookup(pair.heading).stack }}>{pair.heading} (Headings)</span></button>
              <button className={currentFont === pair.body ? 'selected' : ''} type="button" aria-label={`Set body font to ${pair.body}`} onClick={() => onSelect(lookup(pair.body))} title={`Set body font to ${pair.body}`}><span style={{ fontFamily: lookup(pair.body).stack }}>{pair.body} (Body)</span></button>
            </div>)}
            {THEME_FONT_PAIRS.length > 1 && <details className="font-system-details theme-font-more"><summary>More theme fonts</summary><div className="theme-font-list">{THEME_FONT_PAIRS.slice(1).map((pair) => <div className="theme-font-pair" key={pair.name}><strong>{pair.name}</strong><button className={currentFont === pair.heading ? 'selected' : ''} type="button" aria-label={`Set heading font to ${pair.heading}`} onClick={() => onSelect(lookup(pair.heading))} title={`Set heading font to ${pair.heading}`}><small aria-hidden="true">H</small><span style={{ fontFamily: lookup(pair.heading).stack }}>{pair.heading} (Headings)</span></button><button className={currentFont === pair.body ? 'selected' : ''} type="button" aria-label={`Set body font to ${pair.body}`} onClick={() => onSelect(lookup(pair.body))} title={`Set body font to ${pair.body}`}><small aria-hidden="true">B</small><span style={{ fontFamily: lookup(pair.body).stack }}>{pair.body} (Body)</span></button></div>)}</div></details>}
          </div>
        </section>
        <section className="font-picker-section"><div className="font-picker-section-heading"><strong>Recommended Cloud Fonts</strong></div><div className={`font-choice-list ${layout}`}>{(q ? WEB_FONTS.filter(matching) : WEB_FONTS.slice(0, 4)).map(fontButton)}</div>{!q && <details className="font-system-details"><summary>More cloud fonts</summary><div className={`font-choice-list ${layout}`}>{WEB_FONTS.slice(4).map(fontButton)}</div></details>}<details className="font-system-details"><summary>System &amp; device fonts</summary><div className={`font-choice-list ${layout}`}>{SYSTEM_FONTS.filter(matching).map(fontButton)}{deviceFonts.filter(matching).map(fontButton)}</div></details><button className="font-device-scan" type="button" onClick={() => void scanDeviceFonts()}>Scan device fonts</button>{deviceStatus && <p className="font-device-status" role="status">{deviceStatus}</p>}</section>
      </div>
    </section>
  );
}

export function TextColorPopover({
  currentColor,
  currentGradient,
  recentColors,
  onApplyColor,
  onApplyGradient,
  onUseColor,
  style,
}: {
  currentColor: string | null;
  currentGradient: string | null;
  recentColors: string[];
  onApplyColor: (color: string | null) => void;
  onApplyGradient: (gradient: string) => void;
  onUseColor: (color: string) => void;
  style?: CSSProperties;
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [gradientOpen, setGradientOpen] = useState(false);
  const [colorText, setColorText] = useState(currentColor ?? '#7c3aed');
  const [gradientStart, setGradientStart] = useState('#7c3aed');
  const [gradientEnd, setGradientEnd] = useState('#ec4899');
  const [angle, setAngle] = useState('90');
  const [status, setStatus] = useState('');
  const themeColors = useMemo(() => THEME_SHADES.map((shade) => THEME_BASES.map((base, column) => ({ label: `Theme ${column + 1}, shade ${Math.round((shade + 1) * 50)}%`, value: shadeColor(base, shade) }))), []);
  const apply = (color: string) => { onUseColor(color); onApplyColor(color); };

  const pickEyedropper = async () => {
    const eyedropperWindow = window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } };
    if (!eyedropperWindow.EyeDropper) {
      setStatus('Eyedropper is not available here. Use More Fill Colors instead.');
      return;
    }
    try {
      const result = await new eyedropperWindow.EyeDropper().open();
      const color = normalizeColor(result.sRGBHex);
      if (color) apply(color);
      setStatus('');
    } catch {
      setStatus('Eyedropper closed without selecting a color.');
    }
  };

  const applyCustom = () => {
    const color = normalizeColor(colorText);
    if (!color) { setStatus('Enter a valid hex or rgb(r, g, b) color.'); return; }
    apply(color);
    setColorText(color);
    setCustomOpen(false);
    setStatus('');
  };

  return (
    <section className="format-popover text-color-popover" role="dialog" aria-label="Text color picker" style={style}>
      <div className="format-popover-heading"><strong>Text Color</strong><button type="button" onClick={() => onApplyColor(null)}><span className="color-swatch automatic-swatch" aria-hidden="true" />Automatic</button></div>
      <section className="color-palette-section"><h3>Theme Colors</h3><div className="theme-color-grid" aria-label="Theme color shades">{themeColors.map((row, rowIndex) => row.map((color) => <button className={`color-chip ${currentGradient ? '' : currentColor === color.value ? 'selected' : ''}`} key={`${rowIndex}-${color.label}`} style={{ backgroundColor: color.value }} type="button" aria-label={color.label} title={color.label} onClick={() => apply(color.value)} />))}</div></section>
      <section className="color-palette-section"><h3>Standard Colors</h3><div className="standard-color-row">{STANDARD_COLORS.map((color) => <button className={`color-chip ${currentColor === color.value ? 'selected' : ''}`} key={color.value} style={{ backgroundColor: color.value }} type="button" aria-label={color.label} title={`${color.label} ${color.value}`} onClick={() => apply(color.value)} />)}</div></section>
      {recentColors.length > 0 && <section className="color-palette-section"><h3>Recent Colors</h3><div className="standard-color-row">{recentColors.slice(0, 10).map((color) => <button className="color-chip" key={color} style={{ backgroundColor: color }} type="button" aria-label={`Recent ${color}`} title={color} onClick={() => apply(color)} />)}</div></section>}
      <section className="color-palette-section"><h3>Gradient Fill</h3><div className="gradient-presets">{GRADIENTS.map((gradient) => <button className={`gradient-chip ${currentGradient === gradient.value ? 'selected' : ''}`} key={gradient.label} type="button" title={gradient.label} aria-label={gradient.label} style={{ backgroundImage: gradient.value }} onClick={() => { onApplyGradient(gradient.value); onUseColor(gradientFirstColor(gradient.value)); }}><span>{gradient.label}</span></button>)}</div></section>
      <div className="color-picker-actions"><button type="button" onClick={() => setCustomOpen((open) => !open)}><span className="color-swatch" style={{ backgroundColor: currentColor ?? '#7c3aed' }} aria-hidden="true" />{customOpen ? 'Hide custom color' : 'More Colors...'}</button><button type="button" onClick={() => void pickEyedropper()}>⌖ Eyedropper</button></div>
      {customOpen && <div className="custom-color-editor"><input aria-label="Custom fill color" type="color" value={normalizeColor(colorText) ?? '#7c3aed'} onChange={(event) => setColorText(event.currentTarget.value)} /><input aria-label="Custom hex or RGB color" value={colorText} onChange={(event) => setColorText(event.currentTarget.value)} placeholder="#7c3aed or rgb(124, 58, 237)" /><button type="button" onClick={applyCustom}>Apply color</button><button className="custom-gradient-toggle" type="button" onClick={() => setGradientOpen((open) => !open)}>{gradientOpen ? 'Hide custom gradient' : 'More Gradient Colors'}</button>{gradientOpen && <div className="custom-gradient-editor"><label>Start <input aria-label="Gradient start color" type="color" value={gradientStart} onChange={(event) => setGradientStart(event.currentTarget.value)} /></label><label>End <input aria-label="Gradient end color" type="color" value={gradientEnd} onChange={(event) => setGradientEnd(event.currentTarget.value)} /></label><label>Angle <select value={angle} onChange={(event) => setAngle(event.currentTarget.value)}><option value="0">0°</option><option value="45">45°</option><option value="90">90°</option><option value="135">135°</option><option value="180">180°</option><option value="270">270°</option></select></label><button type="button" onClick={() => { const value = `linear-gradient(${Number(angle)}deg, ${gradientStart}, ${gradientEnd})`; onApplyGradient(value); onUseColor(gradientStart); }}>Apply gradient</button></div>}</div>}
      {status && <p className="color-picker-status" role="status">{status}</p>}
    </section>
  );
}

export function HighlightPopover({ currentColor, onApply, style }: { currentColor: string | null; onApply: (color: string | null) => void; style?: CSSProperties }) {
  return (
    <section className="format-popover highlight-popover" role="dialog" aria-label="Highlight color picker" style={style}>
      <div className="format-popover-heading"><strong>Highlight</strong><button type="button" onClick={() => onApply(null)}><span className="color-swatch no-color-swatch" aria-hidden="true" />No Color</button></div>
      <div className="highlight-color-grid">{HIGHLIGHTS.map((color) => <button className={`color-chip ${currentColor === color.value ? 'selected' : ''}`} key={color.value} style={{ backgroundColor: color.value }} type="button" aria-label={color.label} title={`${color.label} ${color.value}`} onClick={() => onApply(color.value)} />)}</div>
    </section>
  );
}
