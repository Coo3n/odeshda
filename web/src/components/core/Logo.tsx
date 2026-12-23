import { useId } from 'react';
import { WORDMARK_OUTLINE } from './logoOutline';

// Distance between the letters and their reflection, in the units of the outline.
const REFLECTION_GAP = 6.4;

interface LogoProps {
  /** Height in px, reflection included. The letters take about the top half. */
  height?: number;
}

/**
 * The Supergeil logo: heavy capitals that rest on their own reflection. It takes the colour of the surrounding text.
 * Only the full wordmark is ported. The "S" mark and the app-icon tile are in design/components/core/Logo.jsx.
 */
export function Logo({ height = 40 }: LogoProps) {
  // Each logo on the page needs its own gradient id.
  const gradientId = 'sg-reflection-' + useId().replace(/:/g, '');
  const { path, x, top, width } = WORDMARK_OUTLINE;
  // The reflection mirrors the letters below the baseline, so the box is twice the letter height plus the gap.
  const boxHeight = REFLECTION_GAP - 2 * top;
  // Pull the reflection out of the flex layout height so flexbox aligns the solid letters, not the fading reflection.
  const reflectionPx = ((REFLECTION_GAP - top) / boxHeight) * height;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg" viewBox={[x, top, width, boxHeight].join(' ')} height={height} width={(height * width) / boxHeight}
      role="img" aria-label="Supergeil" style={{ display: 'block', flex: 'none', marginBottom: -reflectionPx }}
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="0" y1="9.2" x2="0" y2="-70.8">
          <stop offset="0" stopColor="currentColor" stopOpacity=".3" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path fill="currentColor" d={path} />
      <path fill={'url(#' + gradientId + ')'} transform={'matrix(1 0 0 -1 0 ' + REFLECTION_GAP + ')'} d={path} />
    </svg>
  );
}
