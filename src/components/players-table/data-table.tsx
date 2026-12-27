"use client"

import * as React from "react"
import {
  flexRender,
  useTable,
  type ColumnDef,
  type RowData,
  type SortingState,
} from "@tanstack/react-table"
import { sortableTableFeatures, type SortableTableFeatures } from "@/lib/table-features"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { PlayersEmptyState } from "@/components/players-empty-state"
import { PlayersLoadError } from "@/components/players-load-error"
import { useInfiniteScroll } from "@/hooks/use-infinite-scroll"
import { FilterButtons } from "@/components/players-table/filter-buttons"
import type { PlayerFilterType } from "@/types/hooks"
import { cn } from "@/lib/utils"

interface DataTableProps<TData extends RowData> {
  columns: ColumnDef<SortableTableFeatures, TData>[]
  data: TData[]
  isLoading?: boolean
  /** Loading players failed; shows an error state in place of the rows */
  error?: Error | null
  /** No players yet because the browser is offline */
  isOffline?: boolean
  onRetry?: () => void
  initialLoadCount?: number
  hasMore?: boolean
  onLoadMore?: () => void
  activeFilter?: PlayerFilterType
  onFilterChange?: (filter: PlayerFilterType) => void
  searchTerm?: string
  onSearchChange?: (searchTerm: string) => void
}

export function DataTable<TData extends RowData>({
  columns,
  data,
  isLoading,
  error,
  isOffline = false,
  onRetry,
  initialLoadCount = 25,
  hasMore = false,
  onLoadMore,
  activeFilter = 'ALL_BATTERS',
  onFilterChange,
  searchTerm = "",
  onSearchChange,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = React.useState<SortingState>([])

  useInfiniteScroll({
    hasMore,
    onLoadMore: onLoadMore || (() => {}),
    dataLength: data.length,
  })

  const table = useTable({
    features: sortableTableFeatures,
    data,
    columns,
    onSortingChange: setSorting,
    state: {
      sorting,
    },
  })

  const renderTableRows = () => {
    if (isLoading) {
      return Array.from({ length: initialLoadCount }).map((_, i) => (
        <TableRow key={`skeleton-${i}`}>
          {columns.map((_, colIndex) => (
            <TableCell className="p-2" key={`skeleton-${i}-${colIndex}`}>
              <div className="h-2 bg-gray-200 rounded animate-pulse my-1.5" />
            </TableCell>
          ))}
        </TableRow>
      ))
    }

    // Same full-height cell as the empty state so the fixed layout doesn't move
    if (error || isOffline) {
      return (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={columns.length} className="h-[calc(100vh-350px)] text-center">
            <PlayersLoadError onRetry={onRetry} offline={isOffline} />
          </TableCell>
        </TableRow>
      )
    }

    const rows = table.getRowModel().rows
    if (!rows?.length) {
      return (
        <TableRow className="hover:bg-transparent">
          {/* Fills the scroll area below the 40px header and 2px border (308 + 42) */}
          <TableCell colSpan={columns.length} className="h-[calc(100vh-350px)] text-center">
            <PlayersEmptyState message="No results." searchTerm={searchTerm} />
          </TableCell>
        </TableRow>
      )
    }

    return rows.map((row) => (
      <TableRow key={row.id}>
        {row.getAllCells().map((cell) => {
          const isRankColumn = cell.column.id === 'rank'
          const isNameColumn = cell.column.id === 'name_full'

          return (
            <TableCell
              key={cell.id}
              className={cn(
                isRankColumn && 'bg-red w-24 pl-4',
                isNameColumn && 'pl-4'
              )}
            >
              {flexRender(cell.column.columnDef.cell, cell.getContext())}
            </TableCell>
          )
        })}
      </TableRow>
    ))
  }

  return (
    <>
      {/* Search Input and Position Filters - visible but disabled during loading */}
      <div className="flex flex-col mb-4 lg:flex-row lg:items-center lg:justify-between">
        <Input
          name="player-search"
          aria-label="Search Player"
          placeholder="Search Player"
          value={searchTerm ?? ""}
          onChange={(event) => onSearchChange?.(event.target.value)}
          className="max-w-xs mb-4 lg:mb-0"
          disabled={isLoading}
        />
        {/* Filter Buttons */}
        {onFilterChange && (
          <FilterButtons
            activeFilter={activeFilter}
            onFilterChange={onFilterChange}
            disabled={isLoading}
          />
        )}
      </div>

      {/* Table - header always visible, body shows skeleton when loading */}
      <div
        data-slot="table-container"
        className="h-[calc(100vh-308px)] overflow-auto overscroll-none"
      >
      <Table className="min-h-full">
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {renderTableRows()}
        </TableBody>
      </Table>
      </div>
    </>
  )
} 