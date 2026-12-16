/** サイトと同じ書体（IBM Plex Sans・JetBrains Mono。OFL、public/fonts/ にライセンスを同梱） */
import { staticFile } from "remotion";

export const SANS = '"IBM Plex Sans Variable", system-ui, sans-serif';
export const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';

export const fontFaces = `
@font-face { font-family: "IBM Plex Sans Variable"; font-weight: 100 700; src: url(${staticFile("fonts/ibm-plex-sans-latin-wght-normal.woff2")}) format("woff2"); }
@font-face { font-family: "JetBrains Mono Variable"; font-weight: 100 800; src: url(${staticFile("fonts/jetbrains-mono-latin-wght-normal.woff2")}) format("woff2"); }
`;
