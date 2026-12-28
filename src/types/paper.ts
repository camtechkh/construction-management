export type PaperColumn = { label: string; right?: boolean; /** Left out on A5. */ minor?: boolean };
export type PaperSection = { heading?: string; columns: PaperColumn[]; rows: string[][]; /** A closing row with one text for each column. */ foot?: string[]; /** Label and amount under the last columns. */ totals?: [string, string][] };
export type Paper = { title: string; sub: string; info?: [string, string][]; notes?: string; sections: PaperSection[]; signatures?: string[] };
export type Company = { name: string; second: string; address: string; contact: string; taxNumber: string; logo?: string };
