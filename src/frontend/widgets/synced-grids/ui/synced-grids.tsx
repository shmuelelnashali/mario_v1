"use client";

import { AG_GRID_LOCALE_HE_IL } from "@ag-grid-community/locale";
import {
  CellStyleModule,
  colorSchemeDark,
  colorSchemeLight,
  EventApiModule,
  LocaleModule,
  ModuleRegistry,
  NumberFilterModule,
  PaginationModule,
  RowApiModule,
  RowStyleModule,
  ScrollApiModule,
  TextEditorModule,
  TextFilterModule,
  themeQuartz,
} from "ag-grid-community";
import type {
  CellEditRequestEvent,
  ColDef,
  DefaultMenuItem,
  FilterChangedEvent,
  GridApi,
  GridOptions,
  GridReadyEvent,
  PaginationChangedEvent,
  RowClassRules,
  RowDoubleClickedEvent,
} from "ag-grid-community";
import {
  ClipboardModule,
  ColumnMenuModule,
  ContextMenuModule,
  RichSelectModule,
  ServerSideRowModelApiModule,
  ServerSideRowModelModule,
} from "ag-grid-enterprise";
import { AgGridReact } from "ag-grid-react";
import { useTheme } from "next-themes";
import { useImperativeHandle, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { toast } from "sonner";

import {
  ENTITY_STATUS_COLUMN,
  fetchEnrichmentRows,
  fetchRawRows,
  locateRow,
  MARIO_ID_COLUMN,
  MARIO_SELECTED_COLUMN,
  VALIDATION_STATUS_COLUMN,
} from "@/entities/dataset";
import type {
  DatasetGridColumn,
  DatasetGridColumns,
  DatasetRow,
  RowLocation,
  RowPermissions,
  RowsFilterModel,
  ValidationStatus,
  ViewFilter,
} from "@/entities/dataset";
import { useRunTracker } from "@/entities/run";
import { ReturnRowsDialog } from "@/features/approval/approve-rows";
import { withRowStatusColumn } from "@/features/approval/change-row-status";
import type { RowStatusGridContext } from "@/features/approval/change-row-status";
import {
  useDatasetSelection,
  withSelectionColumn,
} from "@/features/select-dataset-rows";
import type { SelectionGridContext } from "@/features/select-dataset-rows";
import {
  ConfirmSelectionEdit,
  selectionEditOf,
  submitCellEdit,
  submitSelectionEdit,
  withCellEditing,
} from "@/features/edit-dataset-cell";
import type { SelectionEdit } from "@/features/edit-dataset-cell";
import {
  FillColumnDialog,
  useColumnMappings,
  withFillHeader,
} from "@/features/fill-column-from-raw";
import { RevalidateButton } from "@/features/revalidate-dataset";
import { copy } from "@/shared/copy";

import { clearColumnFilters } from "../lib/clear-column-filters";
import { createDatasource } from "../lib/create-datasource";
import { createTextMeasure, withHeaderWidths } from "../lib/header-width";
import { withValueLabels } from "../lib/value-labels";
import type { KeysetDatasource } from "../lib/create-datasource";
import { withEntityStatusColumn } from "../lib/entity-status-column";
import { withTableFieldMarks } from "../lib/table-field-marks";
import { withValidationMarks } from "../lib/validation-marks";
import { whenRowLoaded } from "../lib/when-row-loaded";
import {
  combineFilterModels,
  hasSharedFilterDiverged,
} from "../model/combine-filter-models";
import { describeColumnFilter } from "../model/describe-filter";
import { pageOfRow } from "../model/row-position";
import { getPaginationSync } from "../model/sync-pagination";
import { statusFilterModel, statusFilterOf } from "../model/validation-filter";
import { useCellTooltip } from "../model/use-cell-tooltip";
import { useSyncedVerticalScroll } from "../model/use-synced-vertical-scroll";

import { FilterBar } from "./filter-bar";
import type { FilterChipItem } from "./filter-bar";
import { CellTooltip } from "./cell-tooltip";
import { SelectionActions } from "./selection-actions";
import { SentOnlyButton } from "./sent-only-button";
import { ValidationFilter } from "./validation-filter";

ModuleRegistry.registerModules([
  ServerSideRowModelModule,
  // api.refreshServerSide, used to reload the peer grid after a filter.
  ServerSideRowModelApiModule,
  TextFilterModule,
  NumberFilterModule,
  PaginationModule,
  // A feature picked on the map. Each option or API call below needs its
  // module, and without it AG Grid ignores the call — no exception, just
  // nothing happens (the focused row stayed unpainted this way):
  // rowClassRules — paints the focused row.
  RowStyleModule,
  // getRowNode / redrawRows — find and repaint the focused row.
  RowApiModule,
  // addEventListener — wait for a jumped-to page's rows to load.
  EventApiModule,
  // ensureIndexVisible — scroll the picked row into view.
  ScrollApiModule,
  // colDef.cellStyle — centres the selection column's box (without it AG Grid
  // logs error #200 and drops the style). Its colDef.pinned needs nothing:
  // column pinning ships in AG Grid's core.
  CellStyleModule,
  // Hand edits of enrichment cells: typed text, and the list picker (the
  // rich select opens its list on the first click; a native select would
  // need a second).
  TextEditorModule,
  RichSelectModule,
  // Each column's header menu (⋮): pin, move, choose and reset columns.
  ColumnMenuModule,
  // A right click on a cell opens AG Grid's menu, as in the POC: copy, and
  // copy with headers. Without these it falls through to the browser's own.
  ContextMenuModule,
  ClipboardModule,
  // localeText — the grid's own strings (filter menus, paging) in Hebrew.
  LocaleModule,
]);

const PAGE_SIZE = 100;
// Rows per server request. Blocks, not pages, are what the keyset cursors
// chain: a page of 200 is two blocks, a page of 50 half of one.
const BLOCK_SIZE = PAGE_SIZE;

// Header type: the theme draws it, and withHeaderWidths measures it.
const HEADER_FONT_SIZE = 12;
const HEADER_FONT_WEIGHT = 600;

// Dense but readable: the grids share the screen with a map, so trim padding,
// type and chrome to the minimum while keeping 12px text.
const compactQuartz = themeQuartz.withParams({
  fontFamily: "inherit",
  fontSize: 12,
  headerFontSize: HEADER_FONT_SIZE,
  headerFontWeight: HEADER_FONT_WEIGHT,
  iconSize: 12,
  spacing: 4,
  cellHorizontalPadding: 8,
  wrapperBorderRadius: 4,
  borderRadius: 2,
  // Checkboxes follow borderRadius by default, which reads square at 12px.
  checkboxBorderRadius: 4,
  paginationPanelHeight: 32,
  // A shade darker than Quartz's own, so the header reads apart from rows.
  headerBackgroundColor: {
    ref: "foregroundColor",
    mix: 0.07,
    onto: "backgroundColor",
  },
});
const lightTheme = compactQuartz.withPart(colorSchemeLight);
const darkTheme = compactQuartz.withPart(colorSchemeDark);

// The column menu, in this order (AG Grid's own Hebrew labels).
const COLUMN_MENU_ITEMS: DefaultMenuItem[] = [
  "pinSubMenu",
  "moveLeft",
  "moveRight",
  "separator",
  "columnChooser",
  "resetColumns",
];

// Identical row geometry in both grids is what keeps rows aligned while
// scrolling: same heights, same page size, same row count.
function createGridOptions(): GridOptions<DatasetRow> {
  return {
    rowModelType: "serverSide",
    pagination: true,
    paginationPageSize: PAGE_SIZE,
    paginationPageSizeSelector: [50, PAGE_SIZE, 200],
    // One server request per page (at the default page size).
    cacheBlockSize: BLOCK_SIZE,
    rowHeight: 24,
    headerHeight: 28,
    enableRtl: true,
    // AG Grid's own Hebrew pack, so filter menus and paging match the app.
    localeText: AG_GRID_LOCALE_HE_IL,
    alwaysShowHorizontalScroll: true,
    getRowId: ({ data }) => data.row_id,
    defaultColDef: {
      // Sorting one grid alone would break row alignment with the other.
      sortable: false,
      // No floating filter row: filters open from the header's filter icon.
      floatingFilter: false,
      resizable: true,
      // Each column is as wide as its header (withHeaderWidths), not
      // stretched to fill the pane.
      minWidth: 80,
      // Every column keeps two header buttons: its filter and this menu.
      suppressHeaderMenuButton: false,
      mainMenuItems: COLUMN_MENU_ITEMS,
      // A right click on a header does nothing, for now (maybe sorting later).
      suppressHeaderContextMenu: true,
    },
    // Edits go to the server (submitCellEdit), never straight into the row.
    readOnlyEdit: true,
    // A list cell opens its picker on the first click.
    singleClickEdit: true,
    stopEditingWhenCellsLoseFocus: true,
    // Copy only, as in the POC. Cut and paste would write cells around the
    // editor: past its list's check and the row's send/approve rules.
    suppressCutToClipboard: true,
    suppressClipboardPaste: true,
  };
}

const gridOptions = createGridOptions();

const marioIdColumn: ColDef<DatasetRow> = {
  field: MARIO_ID_COLUMN,
  filter: "agTextColumnFilter",
  minWidth: 280,
};

/** Columns come from the Dataset's tables; `kind` picks the filter. */
function toColumnDefs(columns: DatasetGridColumn[]): ColDef<DatasetRow>[] {
  return columns.map((column) =>
    column.id === MARIO_ID_COLUMN
      ? marioIdColumn
      : withValueLabels<DatasetRow>(
          {
            colId: column.filter_id,
            field: column.id,
            filter:
              column.kind === "number"
                ? "agNumberColumnFilter"
                : "agTextColumnFilter",
          },
          column.value_labels,
        ),
  );
}

// AG Grid has no public pixel-scroll API (ensureIndexVisible snaps to rows),
// so sync the element that scrolls vertically. In v36 that is the grid
// viewport (older versions used `.ag-body-viewport`); re-check on upgrade.
function findScrollViewport(container: HTMLElement | null): HTMLElement | null {
  return container?.querySelector<HTMLElement>(".ag-grid-viewport") ?? null;
}

/**
 * The editing grid already reloads itself; the peer must follow. A shared
 * column (mario_id) is mirrored so its filter shows in both grids.
 */
async function syncPeerFilter<TOwn, TPeer>(
  own: GridApi<TOwn>,
  peer: GridApi<TPeer> | null,
): Promise<void> {
  if (!peer) {
    return;
  }
  const ownModel = own.getFilterModel();
  if (
    hasSharedFilterDiverged(ownModel, peer.getFilterModel(), MARIO_ID_COLUMN)
  ) {
    const sharedModel: unknown = ownModel[MARIO_ID_COLUMN] ?? null;
    await peer.setColumnFilterModel(MARIO_ID_COLUMN, sharedModel);
    // Source "api" lets the peer reload without echoing back to us.
    peer.onFilterChanged("api");
    return;
  }
  peer.refreshServerSide({ purge: true });
}

/** Show the page (and page size) the user just picked in the peer grid too. */
function syncPeerPagination<TOwn, TPeer>(
  own: GridApi<TOwn>,
  peer: GridApi<TPeer> | null,
): void {
  if (!peer) {
    return;
  }
  const sync = getPaginationSync(
    {
      page: own.paginationGetCurrentPage(),
      pageSize: own.paginationGetPageSize(),
    },
    {
      page: peer.paginationGetCurrentPage(),
      pageSize: peer.paginationGetPageSize(),
    },
  );
  if (sync.pageSize !== undefined) {
    peer.setGridOption("paginationPageSize", sync.pageSize);
  }
  if (sync.page !== undefined) {
    peer.paginationGoToPage(sync.page);
  }
}

// The focused row — the feature highlighted on the map — in the map's own
// green (app/globals.css). Deliberately NOT AG Grid's row selection: as the
// POC learned, selection is what bulk marking and tagging will need, and one
// grid cannot carry both meanings on the same mechanism.
const FOCUSED_ROW_CLASS = "mario-row-focused";
const SELECTED_ROW_CLASS = "mario-row-selected";

/** What the page drives the grids with when a feature is picked on the map. */
export type SyncedGridsHandle = {
  /**
   * Focus the row in both grids, open the page that holds it and scroll it
   * into view. False when the grids' filter hides it.
   */
  reveal(marioId: string): Promise<boolean>;
  clearFocus(): void;
  /**
   * Filter both grids by an area drawn on the map (by id), or drop it with
   * null. A method, not a prop: drawing is a user action, and the grids
   * answer it by reloading from the top and recounting the header.
   */
  setArea(areaId: string | null): void;
};

type GridPaneProps = {
  title: string;
  /** Beside the title, e.g. the selection pill. */
  actions?: ReactNode;
  containerRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
};

function GridPane({ title, actions, containerRef, children }: GridPaneProps) {
  return (
    <section className="flex min-h-0 min-w-0 flex-col gap-1">
      {/* One fixed height in both panes, whatever sits in it (the selection
          pill is taller than the title): the two grids must start level. */}
      <div className="flex h-6 shrink-0 items-center gap-2">
        <h2 className="text-muted-foreground text-xs font-medium">{title}</h2>
        {actions}
      </div>
      <div
        ref={containerRef}
        className="min-h-0 flex-1"
        onContextMenu={(event) => {
          // A right click on a header does nothing: not the browser's menu either.
          if (
            event.target instanceof Element &&
            event.target.closest(".ag-header")
          ) {
            event.preventDefault();
          }
        }}
      >
        {children}
      </div>
    </section>
  );
}

type SyncedGridsProps = {
  datasetId: string;
  columns: DatasetGridColumns;
  permissions: RowPermissions;
  /** Open filtered to the rows that wait for approval. */
  startsSentOnly: boolean;
  /** A plain prop, not `ref`: it has to pass through next/dynamic. */
  handleRef?: RefObject<SyncedGridsHandle | null>;
  /** The user double-clicked a row in either grid. */
  onRowPick?: (marioId: string) => void;
  /**
   * The filter bar's area chip was removed. The page owns the area (the map
   * draws it), so it clears it there and hands null back through setArea.
   */
  onAreaClear?: () => void;
  /** The filter on screen moved (a column filter or the area): the map follows. */
  onViewFilterChange?: (view: ViewFilter) => void;
};

/** The header font as the theme draws it; the family is inherited from the page. */
function headerFont(): string {
  const family = getComputedStyle(document.body).fontFamily;
  return `${HEADER_FONT_WEIGHT} ${HEADER_FONT_SIZE}px ${family}`;
}

export function SyncedGrids({
  datasetId,
  columns,
  permissions,
  startsSentOnly,
  handleRef,
  onRowPick,
  onAreaClear,
  onViewFilterChange,
}: SyncedGridsProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? darkTheme : lightTheme;
  // Rows are selected from the enrichment grid only. The selection is per
  // mario_id and every row of both grids carries `mario_selected`, so the raw
  // grid paints the same rows through the shared rowClassRules.
  // One measuring canvas for the component's life.
  const [measureHeader] = useState(() => createTextMeasure(headerFont()));
  const rawColumnDefs = withHeaderWidths(
    toColumnDefs(columns.raw),
    measureHeader,
  );
  // The enrichment column whose fill-from-raw dialog is open.
  const [fillTarget, setFillTarget] = useState<DatasetGridColumn | null>(null);
  // Which columns have a recorded mapping: their header is marked.
  const columnMappings = useColumnMappings(datasetId);
  const enrichmentColumnDefs = withHeaderWidths(
    withSelectionColumn(
      withRowStatusColumn(
        withFillHeader(
          withCellEditing(
            withValidationMarks(
              withTableFieldMarks(
                withEntityStatusColumn(toColumnDefs(columns.enrichment)),
                columns.enrichment,
              ),
            ),
            { datasetId, columns: columns.enrichment, permissions },
          ),
          {
            columns: columns.enrichment,
            mappings: columnMappings.data ?? [],
            onFill: setFillTarget,
          },
        ),
        permissions,
      ),
    ),
    measureHeader,
  );

  const rawContainerRef = useRef<HTMLDivElement>(null);
  const enrichmentContainerRef = useRef<HTMLDivElement>(null);
  const rawApiRef = useRef<GridApi<DatasetRow> | null>(null);
  const enrichmentApiRef = useRef<GridApi<DatasetRow> | null>(null);
  const rawSourceRef = useRef<KeysetDatasource<DatasetRow> | null>(null);
  const enrichmentSourceRef = useRef<KeysetDatasource<DatasetRow> | null>(null);
  const [rawViewport, setRawViewport] = useState<HTMLElement | null>(null);
  const [enrichmentViewport, setEnrichmentViewport] =
    useState<HTMLElement | null>(null);

  useSyncedVerticalScroll(rawViewport, enrichmentViewport);
  // One tooltip for the enrichment grid: a failed cell's messages.
  const cellTooltip = useCellTooltip();

  // The drawn area, read by the datasources at request time like the peer
  // grid's filter. Set through the handle's setArea.
  const areaIdRef = useRef<string | null>(null);
  // What the filter bar shows. The grids keep the filter itself; these only
  // mirror it on each change, for rendering.
  const [shownFilterModel, setShownFilterModel] = useState<RowsFilterModel>({});
  const [hasArea, setHasArea] = useState(false);

  /** The filter on screen: both grids' filters together, and the drawn area. */
  const currentFilter = (): ViewFilter => ({
    filterModel: combineFilterModels(
      enrichmentApiRef.current?.getFilterModel() ?? {},
      rawApiRef.current?.getFilterModel() ?? {},
    ),
    areaId: areaIdRef.current,
  });

  const selection = useDatasetSelection({
    datasetId,
    getFilter: currentFilter,
    // A write failed: re-read the blocks on screen for their true
    // `mario_selected`. Not a purge: the selection moves no row, so the
    // keyset cursors still hold.
    onSelectionChanged: () => {
      rawApiRef.current?.refreshServerSide({ purge: false });
      enrichmentApiRef.current?.refreshServerSide({ purge: false });
    },
    // One row's box: set its flag on the loaded row in both grids. A data
    // change re-runs the box and the row's class rules (its colour), with
    // nothing reloaded.
    onRowToggled: (rowId, selected) => {
      for (const api of [rawApiRef.current, enrichmentApiRef.current]) {
        const node = api?.getRowNode(rowId);
        if (node?.data) {
          node.updateData({ ...node.data, [MARIO_SELECTED_COLUMN]: selected });
        }
      }
    },
    // The header box or "clear": every loaded row, the same way.
    onLoadedRowsToggled: (selected) => {
      for (const api of [rawApiRef.current, enrichmentApiRef.current]) {
        api?.forEachNode((node) => {
          if (node.data && node.data[MARIO_SELECTED_COLUMN] !== selected) {
            node.updateData({
              ...node.data,
              [MARIO_SELECTED_COLUMN]: selected,
            });
          }
        });
      }
    },
  });
  // The row whose return to the editor waits for a note.
  const [returningRowId, setReturningRowId] = useState<string | null>(null);
  // Set only by the "sent only" button, never from the column's header.
  const statusFilterKey =
    columns.enrichment.find((column) => column.id === ENTITY_STATUS_COLUMN)
      ?.filter_id ?? ENTITY_STATUS_COLUMN;
  const isSentOnly = statusFilterKey in shownFilterModel;
  // A step towards approval changes the row, not its place, so no purge,
  // unless the status is what the grids are filtered by.
  const onRowMoved = () => {
    if (isSentOnly) {
      onManyRowsWritten();
      return;
    }
    selection.rowsChanged();
    enrichmentApiRef.current?.refreshServerSide({ purge: false });
  };
  // AG Grid hands `context` to the selection's header and cells, which
  // subscribe to the store inside it, and to each row's buttons.
  const gridContext: SelectionGridContext & RowStatusGridContext = {
    selection: selection.store,
    datasetId,
    permissions,
    onRowMoved,
    onReturnRow: setReturningRowId,
  };

  // Each reveal supersedes the one before: a locate answering late must not
  // move the grids away from a newer pick.
  const revealSeqRef = useRef(0);

  // Read as each row renders, so a page that loads after the focus was set
  // (a jump from the map) comes up with the row already green.
  const focusedIdRef = useRef<string | null>(null);
  const rowClassRules: RowClassRules<DatasetRow> = {
    // Selected rows, in both grids, from the server-computed flag: tinted
    // in the grid theme's accent blue (app/globals.css).
    [SELECTED_ROW_CLASS]: ({ data }) => data?.[MARIO_SELECTED_COLUMN] === true,
    [FOCUSED_ROW_CLASS]: ({ data }) =>
      data !== undefined && data.mario_id === focusedIdRef.current,
  };

  /**
   * Move the focus in both grids. Every instance of the record is painted, so
   * the loaded rows are redrawn rather than looked up by one row id.
   */
  const focusRow = (marioId: string | null) => {
    focusedIdRef.current = marioId;
    for (const api of [rawApiRef.current, enrichmentApiRef.current]) {
      api?.redrawRows();
    }
  };

  /**
   * The server handed over the cursor of the row's block: both grids open it
   * by keyset instead of searching for it. Nothing to seed on the first block.
   */
  const seedRowBlock = (
    view: ViewFilter,
    { rowIndex, pageCursor }: RowLocation,
  ) => {
    if (pageCursor === null) {
      return;
    }
    const blockStart = pageOfRow(rowIndex, BLOCK_SIZE) * BLOCK_SIZE;
    rawSourceRef.current?.seedCursor(view, blockStart, pageCursor);
    enrichmentSourceRef.current?.seedCursor(view, blockStart, pageCursor);
  };

  useImperativeHandle(handleRef, () => ({
    async reveal(marioId) {
      const seq = ++revealSeqRef.current;
      const raw = rawApiRef.current;
      const enrichment = enrichmentApiRef.current;
      if (!raw || !enrichment) {
        return false;
      }
      // The filter on screen, exactly as each grid's own datasource sends it.
      const view = currentFilter();
      const location = await locateRow(datasetId, {
        marioId,
        filterModel: view.filterModel,
        areaId: view.areaId,
        pageSize: BLOCK_SIZE,
      });
      if (seq !== revealSeqRef.current) {
        return false;
      }
      if (location === null) {
        focusRow(null);
        return false;
      }
      focusRow(marioId);
      seedRowBlock(view, location);
      const page = pageOfRow(location.rowIndex, raw.paginationGetPageSize());
      // Both grids, not one and the pagination sync: the sync only follows
      // user page changes.
      raw.paginationGoToPage(page);
      enrichment.paginationGoToPage(page);
      const node = await whenRowLoaded(raw, location.rowId);
      if (node?.rowIndex != null && seq === revealSeqRef.current) {
        // By the index the node already knows — never ensureNodeVisible.
        // That one finds its row by calling getRow(i) for every i from 0,
        // and on the server-side model each getRow on an unloaded index
        // creates a stub node: ~900k stubs for a row deep in 1M, each
        // insert scanning the cache, and the tab froze. (The POC hit the
        // same wall and scrolls by the node's own rowIndex too.)
        // The vertical-scroll sync carries the enrichment grid along.
        raw.ensureIndexVisible(node.rowIndex, "middle");
      }
      return true;
    },
    clearFocus() {
      revealSeqRef.current += 1;
      focusRow(null);
    },
    setArea(areaId) {
      areaIdRef.current = areaId;
      setHasArea(areaId !== null);
      // A purge: another area is another ordering, so the keyset cursors of
      // the blocks on screen no longer hold.
      rawApiRef.current?.refreshServerSide({ purge: true });
      enrichmentApiRef.current?.refreshServerSide({ purge: true });
      selection.filterChanged();
      onViewFilterChange?.(currentFilter());
    },
  }));

  // An edit of a selected row, with more than one selected, waits here for
  // the user to confirm it for all of them.
  const [selectionEdit, setSelectionEdit] = useState<SelectionEdit | null>(
    null,
  );
  const [isSelectionEditPending, setIsSelectionEditPending] = useState(false);
  // A fill or a selection edit runs on the server, followed on the page.
  const runTracker = useRunTracker();

  // An edit may fill the cell's parents and clear its children on the server:
  // re-read the blocks on screen. Not a purge, the edit moves no row.
  const onCellEditRequest = (event: CellEditRequestEvent<DatasetRow>) => {
    const selected = selection.store.getSnapshot().summary?.selected ?? 0;
    const edit = selectionEditOf(event, selected, columns.enrichment);
    if (edit) {
      setSelectionEdit(edit);
      return;
    }
    void submitCellEdit(datasetId, event, () => {
      enrichmentApiRef.current?.refreshServerSide({ purge: false });
    });
  };

  // The popup closes once the edit's run starts; the page's bar follows it.
  const confirmSelectionEdit = () => {
    if (!selectionEdit) {
      return;
    }
    if (runTracker.isBusy) {
      toast.error(copy.processing.backgroundRun.busy);
      setSelectionEdit(null);
      return;
    }
    setIsSelectionEditPending(true);
    void submitSelectionEdit({
      datasetId,
      edit: selectionEdit,
      track: runTracker.track,
      onStarted: () => {
        setIsSelectionEditPending(false);
        setSelectionEdit(null);
      },
      onSaved: onManyRowsWritten,
    });
  };

  // A fill or a selection edit touches many rows, and may change which ones
  // a filter matches.
  const onManyRowsWritten = () => {
    rawSourceRef.current?.reset();
    enrichmentSourceRef.current?.reset();
    enrichmentApiRef.current?.refreshServerSide({ purge: true });
    rawApiRef.current?.refreshServerSide({ purge: true });
    selection.rowsChanged();
  };

  // The same row in both grids, so one handler serves both. A double-click,
  // as on the map: a single click is left free for reading and marking rows.
  const onRowDoubleClicked = ({ data }: RowDoubleClickedEvent<DatasetRow>) => {
    if (!data) {
      // A loading placeholder: there is no row to focus yet.
      return;
    }
    revealSeqRef.current += 1;
    focusRow(data.mario_id);
    onRowPick?.(data.mario_id);
  };

  const onRawGridReady = ({ api }: GridReadyEvent<DatasetRow>) => {
    rawApiRef.current = api;
    const datasource = createDatasource({
      fetchRows: (request) => fetchRawRows(datasetId, request),
      getPeerFilterModel: () =>
        enrichmentApiRef.current?.getFilterModel() ?? {},
      getAreaId: () => areaIdRef.current,
    });
    rawSourceRef.current = datasource;
    api.setGridOption("serverSideDatasource", datasource);
    setRawViewport(findScrollViewport(rawContainerRef.current));
  };

  const onEnrichmentGridReady = ({ api }: GridReadyEvent<DatasetRow>) => {
    enrichmentApiRef.current = api;
    const datasource = createDatasource({
      fetchRows: (request) => fetchEnrichmentRows(datasetId, request),
      getPeerFilterModel: () => rawApiRef.current?.getFilterModel() ?? {},
      getAreaId: () => areaIdRef.current,
    });
    enrichmentSourceRef.current = datasource;
    const load = () => {
      api.setGridOption("serverSideDatasource", datasource);
    };
    if (startsSentOnly) {
      // Filter before the first load, so the other rows never flash by.
      void showSentOnly(api).finally(load);
    } else {
      load();
    }
    setEnrichmentViewport(findScrollViewport(enrichmentContainerRef.current));
  };

  // Every change, the peer's mirrored ones included: the header box is read
  // against the filter on screen, so it recounts whenever that moves, and
  // the filter bar redraws its chips.
  const filterChanged = () => {
    const view = currentFilter();
    setShownFilterModel(view.filterModel);
    selection.filterChanged();
    onViewFilterChange?.(view);
  };

  const removeColumnFilters = (keys: string[] | "all") => {
    const apis = [rawApiRef.current, enrichmentApiRef.current].filter(
      (api) => api !== null,
    );
    void clearColumnFilters(apis, keys);
  };

  const showSentOnly = async (api: GridApi<DatasetRow>) => {
    await api.setColumnFilterModel(statusFilterKey, {
      filterType: "text",
      type: "equals",
      filter: "sent",
    });
    // Source "api": no peer sync, so the raw grid is reloaded here.
    api.onFilterChanged("api");
    rawApiRef.current?.refreshServerSide({ purge: true });
  };

  const toggleSentOnly = () => {
    if (isSentOnly) {
      removeColumnFilters([statusFilterKey]);
    } else if (enrichmentApiRef.current) {
      void showSentOnly(enrichmentApiRef.current);
    }
  };

  // The validation quick filter sets the status column's own filter, so the
  // raw grid follows it like any enrichment filter.
  const statusColumnId = columns.enrichment.find(
    (column) => column.id === VALIDATION_STATUS_COLUMN,
  )?.filter_id;
  const setStatusFilter = (status: ValidationStatus | null) => {
    const api = enrichmentApiRef.current;
    if (!api || !statusColumnId) {
      return;
    }
    void api
      .setColumnFilterModel(statusColumnId, statusFilterModel(status))
      .then(() => {
        api.onFilterChanged("columnFilter");
      });
  };

  const clearAll = () => {
    if (hasArea) {
      onAreaClear?.();
    }
    removeColumnFilters("all");
  };

  // Chips read the column by its field name, as the grid headers do.
  const columnNames = new Map<string, string>(
    [...columns.raw, ...columns.enrichment].map((column) => [
      column.id === MARIO_ID_COLUMN ? MARIO_ID_COLUMN : column.filter_id,
      column.id,
    ]),
  );
  const chips: FilterChipItem[] = Object.entries(shownFilterModel)
    .map(([key, filter]) => ({
      key,
      column: columnNames.get(key) ?? key,
      ...describeColumnFilter(filter),
      ...(key === statusFilterKey && {
        column: copy.processing.entityStatus.header,
        clauses: [copy.processing.entityStatus.values.sent],
      }),
    }))
    .filter((chip) => chip.clauses.length > 0);

  const onRawFilterChanged = ({
    api,
    source,
  }: FilterChangedEvent<DatasetRow>) => {
    if (source !== "api") {
      void syncPeerFilter(api, enrichmentApiRef.current);
    }
    filterChanged();
  };

  const onEnrichmentFilterChanged = ({
    api,
    source,
  }: FilterChangedEvent<DatasetRow>) => {
    if (source !== "api") {
      void syncPeerFilter(api, rawApiRef.current);
    }
    filterChanged();
  };

  const onRawPaginationChanged = ({
    api,
    newPage,
    newPageSize,
  }: PaginationChangedEvent<DatasetRow>) => {
    if (newPage || newPageSize) {
      syncPeerPagination(api, enrichmentApiRef.current);
    }
  };

  const onEnrichmentPaginationChanged = ({
    api,
    newPage,
    newPageSize,
  }: PaginationChangedEvent<DatasetRow>) => {
    if (newPage || newPageSize) {
      syncPeerPagination(api, rawApiRef.current);
    }
  };

  // The page is RTL, so the first pane sits on the right: enrichment, where
  // rows are marked, then raw on the left.
  return (
    <div className="flex h-full min-h-0 flex-col gap-1">
      <FilterBar
        chips={chips}
        hasArea={hasArea}
        selection={selection.store}
        onRemoveFilter={(key) => {
          removeColumnFilters([key]);
        }}
        onRemoveArea={() => onAreaClear?.()}
        onClearAll={clearAll}
      />
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-2">
        <GridPane
          title={copy.processing.enrichmentTable}
          actions={
            <>
              {permissions.canApprove ? (
                <SentOnlyButton isOn={isSentOnly} onToggle={toggleSentOnly} />
              ) : null}
              <SelectionActions
                datasetId={datasetId}
                selection={selection.store}
                canSend={permissions.canEdit}
                onSent={onManyRowsWritten}
              />
              {statusColumnId ? (
                <ValidationFilter
                  onChange={setStatusFilter}
                  value={statusFilterOf(shownFilterModel, statusColumnId)}
                />
              ) : null}
              <RevalidateButton
                datasetId={datasetId}
                onDone={onManyRowsWritten}
              />
            </>
          }
          containerRef={enrichmentContainerRef}
        >
          <AgGridReact<DatasetRow>
            {...gridOptions}
            theme={theme}
            columnDefs={enrichmentColumnDefs}
            context={gridContext}
            rowClassRules={rowClassRules}
            onGridReady={onEnrichmentGridReady}
            onFilterChanged={onEnrichmentFilterChanged}
            onPaginationChanged={onEnrichmentPaginationChanged}
            onRowDoubleClicked={onRowDoubleClicked}
            onCellEditRequest={onCellEditRequest}
            onCellMouseOver={cellTooltip.onCellMouseOver}
            onCellMouseOut={cellTooltip.close}
            onBodyScroll={cellTooltip.close}
          />
        </GridPane>
        <GridPane
          title={copy.processing.rawTable}
          containerRef={rawContainerRef}
        >
          <AgGridReact<DatasetRow>
            {...gridOptions}
            theme={theme}
            columnDefs={rawColumnDefs}
            rowClassRules={rowClassRules}
            onGridReady={onRawGridReady}
            onFilterChanged={onRawFilterChanged}
            onPaginationChanged={onRawPaginationChanged}
            onRowDoubleClicked={onRowDoubleClicked}
          />
        </GridPane>
      </div>
      <CellTooltip
        cell={cellTooltip.cell}
        isOpen={cellTooltip.isOpen}
        onClose={cellTooltip.close}
      />
      <ConfirmSelectionEdit
        edit={selectionEdit}
        isPending={isSelectionEditPending}
        onCancel={() => {
          setSelectionEdit(null);
        }}
        onConfirm={confirmSelectionEdit}
      />
      {returningRowId !== null ? (
        <ReturnRowsDialog
          datasetId={datasetId}
          rowIds={[returningRowId]}
          onClose={() => {
            setReturningRowId(null);
          }}
          onReturned={onRowMoved}
        />
      ) : null}
      <FillColumnDialog
        datasetId={datasetId}
        target={fillTarget}
        rawColumns={columns.raw}
        onClose={() => {
          setFillTarget(null);
        }}
        onFilled={onManyRowsWritten}
      />
    </div>
  );
}
