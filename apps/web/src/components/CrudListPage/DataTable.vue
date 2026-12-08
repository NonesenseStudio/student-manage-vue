<script setup lang="ts">
import { computed, h, useSlots } from "vue";
import {
  NButton,
  NDataTable,
  NDropdown,
  NSpace,
  type DataTableColumns,
} from "naive-ui";
import type { ActionButtonConfig, ColumnConfig, CrudRecord } from "./types";
import { getValue } from "./utils";

const props = defineProps<{
  columns: ColumnConfig[];
  rows: CrudRecord[];
  loading: boolean;
  idField: string;
  page: number;
  pageSize: number;
}>();
const slots = useSlots();
function shown(actions: ActionButtonConfig[] | undefined, row: CrudRecord) {
  return (actions ?? []).filter((action) =>
    typeof action.show === "function"
      ? action.show(row)
      : action.show !== false,
  );
}
const columns = computed<DataTableColumns<CrudRecord>>(() =>
  props.columns.map((column, index) => ({
    title: column.label,
    key: column.prop ?? `${column.type ?? "column"}-${index}`,
    width: column.width,
    minWidth: column.minWidth,
    fixed: column.fixed,
    align: column.align,
    ellipsis: column.showOverflowTooltip === false ? false : { tooltip: true },
    render: (row: CrudRecord, rowIndex: number) => {
      if (column.type === "index")
        return (props.page - 1) * props.pageSize + rowIndex + 1;
      if (column.type === "action") {
        const actions = shown(column.actions, row);
        const dropdown = shown(column.dropdownActions, row);
        const buttons = actions.map((action) =>
          h(
            NButton,
            {
              text: true,
              type:
                action.type === "danger" ? "error" : (action.type ?? "default"),
              class: action.className,
              onClick: () => action.onClick?.(row),
            },
            { default: () => action.label },
          ),
        );
        if (dropdown.length || column.alwaysShowDropdown)
          buttons.push(
            h(
              NDropdown,
              {
                options: dropdown.map((action, i) => ({
                  label: action.label,
                  key: i,
                })),
                onSelect: (key: number) => dropdown[key]?.onClick?.(row),
              },
              {
                default: () =>
                  h(
                    NButton,
                    { text: true, disabled: !dropdown.length },
                    { default: () => column.dropdownText ?? "更多" },
                  ),
              },
            ),
          );
        return h(
          NSpace,
          { wrap: false },
          { default: () => [...buttons, ...(slots.action?.({ row }) ?? [])] },
        );
      }
      if (column.slot) return slots[column.slot]?.({ row }) ?? null;
      if (column.render) return column.render(row);
      const value = column.prop ? getValue(row, column.prop) : undefined;
      return column.formatter
        ? column.formatter(row, column, value)
        : value == null
          ? ""
          : String(value);
    },
  })),
);
const scrollX = computed(() =>
  props.columns.reduce(
    (width, column) =>
      width +
      (typeof column.width === "number"
        ? column.width
        : (column.minWidth ?? 160)),
    0,
  ),
);
</script>

<template>
  <NDataTable
    :columns="columns"
    :data="rows"
    :loading="loading"
    :row-key="(row) => row[idField]"
    :pagination="false"
    :scroll-x="scrollX"
  />
</template>
