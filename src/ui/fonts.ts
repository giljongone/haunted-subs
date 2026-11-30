// OFL fonts bundled from npm (NFR-008, NFR-011): latin woff2 only, no CDN.
import cinzelCaps500 from '@fontsource/cinzel/files/cinzel-latin-500-normal.woff2?url';
import cinzelCaps700 from '@fontsource/cinzel/files/cinzel-latin-700-normal.woff2?url';
import cinzel700 from '@fontsource/cinzel-decorative/files/cinzel-decorative-latin-700-normal.woff2?url';
import cormorant600 from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2?url';
import cormorant600i from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2?url';
import cormorant500i from '@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2?url';
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';

const faces: [string, string, number, string][] = [
  ['Cinzel Decorative', cinzel700, 700, 'normal'],
  ['Cinzel', cinzelCaps500, 500, 'normal'],
  ['Cinzel', cinzelCaps700, 700, 'normal'],
  ['Cormorant Garamond', cormorant500i, 500, 'italic'],
  ['Cormorant Garamond', cormorant600, 600, 'normal'],
  ['Cormorant Garamond', cormorant600i, 600, 'italic'],
  ['Inter', inter400, 400, 'normal'],
  ['Inter', inter600, 600, 'normal'],
];

const css = faces
  .map(([family, url, weight, style]) => `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};font-display:swap;src:url(${url}) format('woff2');}`)
  .join('\n');

const el = document.createElement('style');
el.setAttribute('data-fonts', 'ofl');
el.textContent = css;
document.head.appendChild(el);
