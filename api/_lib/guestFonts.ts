// The game's fonts (Inter, and JetBrains Mono for the numbers), embedded
// in api/_fonts/fonts.ts so nothing has to be fetched.
import { inter600, inter700, inter800, mono700 } from '../_fonts/fonts.js';

function fontData(base64: string): ArrayBuffer {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export function guestFonts() {
  return [
    { name: 'Inter', data: fontData(inter600), weight: 600 as const, style: 'normal' as const },
    { name: 'Inter', data: fontData(inter700), weight: 700 as const, style: 'normal' as const },
    { name: 'Inter', data: fontData(inter800), weight: 800 as const, style: 'normal' as const },
    { name: 'JetBrains Mono', data: fontData(mono700), weight: 700 as const, style: 'normal' as const },
  ];
}
