import { ImageResponse } from 'next/og';

import { playPalette } from '@/lib/playPalette';
import { pressStartFontDef } from '@/lib/pressStartFont';

export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

const SHADOW_STRIP_PX = 2;

/** Favicon: mini title screen (felt stage + “fb” wordmark). */
export default function Icon() {
  const { felt, windowHighlight, shadow } = playPalette;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: felt,
      }}
    >
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: windowHighlight,
          fontFamily: pressStartFontDef.name,
          fontSize: 16,
          lineHeight: 1,
          letterSpacing: -1,
          textShadow: `0 1px 0 ${shadow}`,
        }}
      >
        fb
      </div>
      <div
        style={{
          height: SHADOW_STRIP_PX,
          width: '100%',
          backgroundColor: shadow,
          flexShrink: 0,
        }}
      />
    </div>,
    {
      ...size,
      fonts: [pressStartFontDef],
    },
  );
}
