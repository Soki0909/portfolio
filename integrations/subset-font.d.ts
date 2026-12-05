declare module "subset-font" {
  /** フォントを、与えた文字に使うグリフだけに絞る（harfbuzz の subsetter） */
  export default function subsetFont(
    font: Uint8Array,
    text: string,
    options?: { targetFormat?: "sfnt" | "woff" | "woff2" | "truetype" },
  ): Promise<Uint8Array>;
}
