export declare const USAGE: string;
export declare function parseVerifyArgs(argv: string[]): {
  noE2e: boolean;
  e2eArgs: string[];
  unknown: string[];
};
export declare function playwrightCommand(args: string[]): { file: string; args: string[] };
