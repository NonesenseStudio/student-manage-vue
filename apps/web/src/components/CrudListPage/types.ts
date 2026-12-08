import type { Component, VNodeChild } from "vue";
import type { FormItemRule, SelectOption, TreeSelectOption } from "naive-ui";

export type CrudRecord = Record<string, any>;
export type FormItemType =
  | "input"
  | "textarea"
  | "number"
  | "select"
  | "tree-select"
  | "date"
  | "daterange"
  | "switch"
  | "radio"
  | "custom";

export interface FormItemConfig {
  field: string;
  label: string;
  type?: FormItemType;
  placeholder?: string;
  options?: SelectOption[];
  treeData?: TreeSelectOption[];
  defaultValue?: any;
  required?: boolean;
  rules?: FormItemRule | FormItemRule[];
  visible?:
    boolean | ((data: CrudRecord, context: { isEdit: boolean }) => boolean);
  disabled?: boolean;
  disableOnEdit?: boolean;
  passFormData?: boolean;
  component?: Component | string;
  props?: Record<string, any>;
  span?: number;
  tooltip?: string;
}

export interface SearchItemConfig extends FormItemConfig {
  collapsible?: boolean;
}

export interface ActionButtonConfig {
  label: string;
  type?: "primary" | "success" | "warning" | "danger" | "info";
  show?: boolean | ((row: CrudRecord) => boolean);
  onClick?: (row: CrudRecord) => void;
  className?: string;
}

export interface ColumnConfig {
  prop?: string;
  label: string;
  type?: "index" | "action";
  width?: number | string;
  minWidth?: number;
  fixed?: "left" | "right";
  align?: "left" | "center" | "right";
  showOverflowTooltip?: boolean;
  formatter?: (row: CrudRecord, column: ColumnConfig, value: any) => string;
  render?: (row: CrudRecord) => VNodeChild;
  slot?: string;
  actions?: ActionButtonConfig[];
  dropdownActions?: ActionButtonConfig[];
  dropdownText?: string;
  alwaysShowDropdown?: boolean;
}

export interface CrudApi {
  page?: (
    params: CrudRecord,
  ) => Promise<{ data: { records: CrudRecord[]; total: number } }>;
  list?: (params: CrudRecord) => Promise<{ data: CrudRecord[] }>;
  create?: (data: CrudRecord) => Promise<unknown>;
  update?: (id: any, data: CrudRecord) => Promise<unknown>;
  delete?: (value: any) => Promise<unknown>;
  detail?: (id: any) => Promise<{ data: CrudRecord }>;
}
