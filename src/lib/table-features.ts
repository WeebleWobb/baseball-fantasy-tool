import {
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
} from "@tanstack/react-table";

// TanStack Table v9 bundles only the features a table registers. The core row
// model, cells, and header groups are always included.

// Draft list tables: plain rows, no sorting or column visibility.
export const basicTableFeatures = tableFeatures({});
export type BasicTableFeatures = typeof basicTableFeatures;

// Players table: sortable columns.
export const sortableTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});
export type SortableTableFeatures = typeof sortableTableFeatures;
