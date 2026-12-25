import { ImageResponse } from 'next/og';

import { playPalette } from '@/lib/playPalette';
import { pressStartFontDef } from '@/lib/pressStartFont';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Apple touch icon: start-screen title on the play stage. */
export default function AppleIcon() {
  const { felt, feltBorder, windowHighlight, shadow } = playPalette;
  const title = 'flip-bo';

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: felt,
        border: `4px solid ${feltBorder}`,
      }}
    >
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingBottom: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            color: windowHighlight,
            fontFamily: pressStartFontDef.name,
            fontSize: 22,
            lineHeight: 1.4,
            textShadow: `0 4px 0 ${shadow}`,
          }}
        >
          {title.split('').map((letter, index) => (
            <span key={index}>{letter}</span>
          ))}
        </div>
      </div>
      <div
        style={{
          height: 8,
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
