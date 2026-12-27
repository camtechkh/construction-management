export const FONT_SIZES = [90, 100, 112, 125, 140];

export const fontPercent = (saved: string | undefined) => FONT_SIZES.find((s) => String(s) === saved) ?? 100;
