export type ColumnType = "text" | "code" | "date" | "datetime" | "number" | "money" | "status" | "image";
export type Column = { key: string; label: string; type: ColumnType; sortable?: boolean; /** Dropped first on narrow paper. */ minor?: boolean; total?: boolean };
export type Cell = string | number | null;
export type Row = { id: string; href?: string; cells: Record<string, Cell>; /** Marks rows that need attention. */ alert?: boolean };
export type Filter = { name: string; label: string; options?: { value: string; label: string }[]; lookup?: import("./defs").LookupKey };
export type ListResult = { key: string; title: string; columns: Column[]; rows: Row[]; total: number; page: number; pageSize: number; totals?: Record<string, number> };
export type ListParams = Record<string, string | undefined>;
