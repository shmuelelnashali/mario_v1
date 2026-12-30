import "server-only";

/** Client grid filter model (AG Grid simple filters), keyed by column id. */
export type TextFilterOperation =
  | "empty"
  | "blank"
  | "notBlank"
  | "equals"
  | "notEqual"
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith";

export type NumberFilterOperation =
  | "empty"
  | "blank"
  | "notBlank"
  | "equals"
  | "notEqual"
  | "lessThan"
  | "lessThanOrEqual"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "inRange";

export type TextFilterCondition = {
  filterType: "text";
  type?: TextFilterOperation | null;
  filter?: string | null;
};

export type NumberFilterCondition = {
  filterType: "number";
  type?: NumberFilterOperation | null;
  filter?: number | null;
  filterTo?: number | null;
};

export type FilterCondition = TextFilterCondition | NumberFilterCondition;

export type CombinedFilterCondition = {
  filterType: "text" | "number";
  operator: "AND" | "OR";
  conditions: FilterCondition[];
};

export type ColumnFilter = FilterCondition | CombinedFilterCondition;

export type FilterModel = Record<string, ColumnFilter>;

/**
 * One entry of a row selection's log: the grids' filter at the moment "select
 * all" was pressed, or the ids of rows ticked one by one — never the ids a
 * filter expands to, so selecting two million rows is one entry. `add` widens
 * the selection, `sub` takes its share back out. See compileSelection.
 *
 * `area_id` is the area drawn on the map when it was pressed: part of the
 * filter on screen, so "select all" inside an area selects only what is in it.
 */
export type SelectionRound =
  | { op: "add" | "sub"; filter_model: FilterModel; area_id?: string | null }
  | { op: "add" | "sub"; ids: string[] };
