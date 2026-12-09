<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, useSlots } from "vue";
import {
  NButton,
  NCard,
  NModal,
  NPagination,
  NSpace,
  useMessage,
  NIcon,
} from "naive-ui";
import SearchBar from "./SearchBar.vue";
import DataTable from "./DataTable.vue";
import FormDialog from "./form/FormDialog.vue";
import type {
  ColumnConfig,
  CrudApi,
  CrudRecord,
  FormItemConfig,
  SearchItemConfig,
} from "./types";
import Reload from "@vicons/ionicons5/es/Reload";
import ChevronForwardOutline from "@vicons/ionicons5/es/ChevronForwardOutline";
import ChevronDownOutline from "@vicons/ionicons5/es/ChevronDownOutline";

const props = withDefaults(
  defineProps<{
    columns: ColumnConfig[];
    api?: CrudApi;
    searchItems?: SearchItemConfig[];
    formItems?: FormItemConfig[];
    addTitle?: string;
    editTitle?: string;
    formDialogWidth?: string | number;
    formLoading?: boolean;
    pagination?: boolean;
    autoExpandTree?: boolean;
    showExpandToggle?: boolean;
    fetchData?: (params: CrudRecord) => Promise<{
      data: { records: CrudRecord[]; total: number } | CrudRecord[];
    }>;
    addMethod?: (data: CrudRecord) => Promise<unknown>;
    editMethod?: (data: CrudRecord) => Promise<unknown>;
    deleteMethod?: (value: any) => Promise<unknown>;
    detailMethod?: (
      id: any,
      row: CrudRecord,
    ) => Promise<{ data: CrudRecord } | CrudRecord>;
    showAdd?: boolean;
    showRefresh?: boolean;
    hasSider?: boolean;
    siderWidth?: number;
    idField?: string;
    deleteContent?: string;
  }>(),
  {
    searchItems: () => [],
    formItems: () => [],
    addTitle: "新增",
    editTitle: "编辑",
    formLoading: false,
    pagination: true,
    showAdd: true,
    showExpandToggle: false,
    showRefresh: true,
    hasSider: false,
    siderWidth: 240,
    idField: "id",
    deleteContent: "确定要删除这条数据吗？",
  },
);
const emit = defineEmits<{
  search: [params: CrudRecord];
  "page-change": [page: number, pageSize: number];
  error: [error: unknown];
}>();
const slots = useSlots();
const message = useMessage();
const searchBar = ref<InstanceType<typeof SearchBar> | null>(null);
const dataTable = ref<InstanceType<typeof DataTable> | null>(null);
const rows = shallowRef<CrudRecord[]>([]);
const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const filters = ref<CrudRecord>({});
const loading = ref(false);
const saving = ref(false);
const deleting = ref(false);
const visible = ref(false);
const confirmDelete = ref(false);
const deleteValue = shallowRef<any>();
const editingRow = shallowRef<CrudRecord | null>(null);
const initialValues = shallowRef<CrudRecord>({});
const formLoading = computed(() => saving.value || props.formLoading);
let requestSequence = 0;

async function refresh() {
  const sequence = ++requestSequence;
  loading.value = true;
  try {
    const params = props.pagination
      ? { ...filters.value, pageNum: page.value, pageSize: pageSize.value }
      : { ...filters.value };
    const fetch =
      props.fetchData ?? (props.pagination ? props.api?.page : props.api?.list);
    if (!fetch) throw new Error("未配置列表查询方法");
    const result = await fetch(params);
    if (sequence !== requestSequence) return;
    if (props.pagination) {
      if (Array.isArray(result.data)) throw new Error("分页查询响应格式错误");
      rows.value = result.data.records;
      total.value = result.data.total;
    } else {
      if (!Array.isArray(result.data)) throw new Error("列表查询响应格式错误");
      rows.value = result.data;
      total.value = result.data.length;
    }
  } catch (error) {
    if (sequence === requestSequence) {
      rows.value = [];
      total.value = 0;
      emit("error", error);
    }
  } finally {
    if (sequence === requestSequence) loading.value = false;
  }
}
function search(params: CrudRecord) {
  filters.value = { ...params };
  page.value = 1;
  emit("search", { ...params });
  emit("page-change", page.value, pageSize.value);
  void refresh();
}
function setSearchParams(params: CrudRecord) {
  searchBar.value?.setValues(params);
  search({ ...filters.value, ...params });
}
function changePage(value: number) {
  page.value = value;
  emit("page-change", page.value, pageSize.value);
  void refresh();
}
function changePageSize(value: number) {
  pageSize.value = value;
  changePage(1);
}
function openAddDialog(values: CrudRecord = {}) {
  editingRow.value = null;
  initialValues.value = values;
  visible.value = true;
}
async function openEditDialog(row: CrudRecord) {
  try {
    const detail = props.detailMethod ?? props.api?.detail;
    const result = detail ? await detail(row[props.idField], row) : row;
    editingRow.value =
      detail && result && "data" in result
        ? (result.data as CrudRecord)
        : (result as CrudRecord);
    visible.value = true;
  } catch (error) {
    emit("error", error);
  }
}
function closeDialog() {
  if (!formLoading.value) visible.value = false;
}
async function submit(data: CrudRecord) {
  if (formLoading.value) return;
  saving.value = true;
  try {
    if (editingRow.value) {
      if (props.editMethod) await props.editMethod(data);
      else if (props.api?.update)
        await props.api.update(editingRow.value[props.idField], data);
      else throw new Error("未配置编辑方法");
    } else {
      const create = props.addMethod ?? props.api?.create;
      if (!create) throw new Error("未配置新增方法");
      await create(data);
    }
    visible.value = false;
    message.success("保存成功");
    await refresh();
  } catch (error) {
    emit("error", error);
  } finally {
    saving.value = false;
  }
}
function handleDelete(value: any) {
  deleteValue.value = value;
  confirmDelete.value = true;
}
async function remove() {
  if (deleting.value) return false;
  deleting.value = true;
  try {
    const action = props.deleteMethod ?? props.api?.delete;
    if (!action) throw new Error("未配置删除方法");
    await action(deleteValue.value);
    confirmDelete.value = false;
    message.success("删除成功");
    page.value = 1;
    emit("page-change", page.value, pageSize.value);
    await refresh();
  } catch (error) {
    emit("error", error);
  } finally {
    deleting.value = false;
  }
  return false;
}
onMounted(() => {
  filters.value = searchBar.value?.getValues() ?? {};
  void refresh();
});
defineExpose({
  refresh,
  openAddDialog,
  openEditDialog,
  closeDialog,
  handleDelete,
  setSearchParams,
});
</script>

<template>
  <div class="crud-layout">
    <aside v-if="hasSider" :style="{ width: `${siderWidth}px` }">
      <slot name="aside" />
    </aside>
    <main class="crud-main">
      <slot name="header" />
      <NCard v-if="searchItems.length" size="small" class="crud-search-card">
        <SearchBar ref="searchBar" :items="searchItems" @search="search" />
      </NCard>
      <NCard
        size="small"
        class="crud-table-card"
        content-style="display: flex; flex-direction: column; min-height: 0"
      >
        <div class="crud-toolbar">
          <NSpace>
            <slot name="toolbar-left" />
            <NButton
              v-if="showAdd && formItems.length"
              type="primary"
              @click="openAddDialog()"
            >
              新增
            </NButton>
          </NSpace>
          <NSpace>
            <slot name="toolbar-right" />
            <NButton
              v-if="showExpandToggle"
              @click="dataTable?.toggleExpandAll()"
            >
              <template #icon>
                <n-icon>
                  <ChevronDownOutline v-if="dataTable?.allExpanded" />
                  <ChevronForwardOutline v-else />
                </n-icon>
              </template>
              {{ dataTable?.allExpanded ? "折叠全部" : "展开全部" }}
            </NButton>
            <NButton v-if="showRefresh" :loading="loading" @click="refresh">
              <template #icon>
                <n-icon><Reload /></n-icon>
              </template>
            </NButton>
          </NSpace>
        </div>
        <DataTable
          ref="dataTable"
          :columns="columns"
          :rows="rows"
          :loading="loading"
          :id-field="idField"
          :page="page"
          :page-size="pageSize"
          :auto-expand-tree="autoExpandTree"
        >
          <template v-for="(_, name) in slots" #[name]="scope">
            <slot :name="name" v-bind="scope ?? {}" />
          </template>
        </DataTable>
        <NPagination
          v-if="pagination"
          class="crud-pagination"
          :page="page"
          :page-size="pageSize"
          :item-count="total"
          :page-sizes="[10, 20, 50, 100]"
          show-size-picker
          @update:page="changePage"
          @update:page-size="changePageSize"
        />
      </NCard>
    </main>
    <FormDialog
      v-if="formItems.length"
      :visible="visible"
      :items="formItems"
      :data="editingRow"
      :initial-values="initialValues"
      :is-edit="!!editingRow"
      :title="editingRow ? editTitle : addTitle"
      :width="formDialogWidth"
      :loading="formLoading"
      @update:visible="
        (value) => {
          if (!formLoading) visible = value;
        }
      "
      @submit="submit"
    />
    <NModal
      :show="confirmDelete"
      preset="dialog"
      title="确认删除"
      :content="deleteContent"
      positive-text="删除"
      negative-text="取消"
      :loading="deleting"
      :mask-closable="!deleting"
      @positive-click="remove"
      @negative-click="confirmDelete = false"
      @close="confirmDelete = false"
    />
  </div>
</template>

<style scoped>
.crud-layout {
  display: flex;
  gap: 16px;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
.crud-layout aside {
  flex: none;
  max-width: 100%;
}
.crud-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  min-height: 0;
}
.crud-search-card {
  flex-shrink: 0;
}
.crud-table-card {
  flex: 1;
  min-height: 160px;
}
.crud-toolbar {
  display: flex;
  flex-shrink: 0;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}
.crud-pagination {
  flex-shrink: 0;
  justify-content: flex-end;
  margin-top: 16px;
}
@media (max-width: 600px) {
  .crud-layout {
    flex-direction: column;
  }
  .crud-layout aside {
    width: 100% !important;
  }
}
</style>
