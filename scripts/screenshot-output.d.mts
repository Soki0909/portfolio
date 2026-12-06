export declare const MANIFEST: string;
export declare const DIRS: string[];
export interface OutputTarget {
  dir: string;
  base: string;
  split?: boolean;
}
export interface Output {
  adopted: number;
  conflicts(targets: OutputTarget[]): string[];
  clean(): number;
  record(rel: string): void;
}
export declare function openOutput(out: string, options?: { legacy?: boolean }): Output;
