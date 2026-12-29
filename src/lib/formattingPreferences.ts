export interface FormattingPreferences {
  pinnedFonts: string[];
  recentFonts: string[];
  recentColors: string[];
}

export const EMPTY_FORMATTING_PREFERENCES: FormattingPreferences = {
  pinnedFonts: [],
  recentFonts: [],
  recentColors: [],
};

function preferencesKey(ownerId?: string) {
  return `somaflix-studio-formatting:v1:${ownerId || 'session'}`;
}

function stringList(value: unknown, limit: number) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.length <= 80).slice(0, limit);
}

export function readFormattingPreferences(ownerId?: string): FormattingPreferences {
  try {
    const raw = localStorage.getItem(preferencesKey(ownerId));
    if (!raw) return { ...EMPTY_FORMATTING_PREFERENCES };
    const value = JSON.parse(raw) as Partial<FormattingPreferences>;
    return {
      pinnedFonts: stringList(value.pinnedFonts, 30),
      recentFonts: stringList(value.recentFonts, 12),
      recentColors: stringList(value.recentColors, 16),
    };
  } catch {
    return { ...EMPTY_FORMATTING_PREFERENCES };
  }
}

export function writeFormattingPreferences(ownerId: string | undefined, preferences: FormattingPreferences) {
  try {
    localStorage.setItem(preferencesKey(ownerId), JSON.stringify(preferences));
  } catch {
    // Formatting remains available when browser storage is disabled or full.
  }
}
