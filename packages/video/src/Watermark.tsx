import React from 'react';
import { AbsoluteFill } from 'remotion';

import type { LaunchLanguage } from '@memorialvideo/contracts';

import { resolveTheme, type ThemeTokens } from './theme';

const PREVIEW: Record<LaunchLanguage, string> = {
  en: 'Preview',
  nl: 'Voorbeeld',
  de: 'Vorschau',
  fr: 'Aperçu',
  es: 'Vista previa',
  pt: 'Pré-visualização',
  it: 'Anteprima',
  pl: 'Podgląd',
};

export function Watermark({
  theme = resolveTheme('timeless'),
  locale = 'en',
}: {
  theme?: ThemeTokens;
  locale?: LaunchLanguage;
}) {
  return (
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'flex-end',
        padding: 56,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          fontFamily: theme.bodyFamily,
          fontSize: 22,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: theme.watermark,
        }}
      >
        {PREVIEW[locale] ?? PREVIEW.en} · MemorialVideo
      </div>
    </AbsoluteFill>
  );
}
