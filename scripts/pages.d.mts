export declare const basicPages: string[];
export declare const allPages: string[];
export declare const samplePages: string[];
export declare function frontmatter(text: string): Record<string, unknown>;
export declare function collectPages(root: string): {
  basicPages: string[];
  allPages: string[];
  samplePages: string[];
};
