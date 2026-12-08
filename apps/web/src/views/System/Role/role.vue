<script setup lang="ts">
import { computed, ref } from "vue";
import { NButton } from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  CrudApi,
  FormItemConfig,
  SearchItemConfig,
} from "@/components/CrudListPage/types";
import * as management from "@/api/management";

const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const builtinEditing = ref(false);
const searchItems: SearchItemConfig[] = [
  { field: "name", label: "角色名称", props: { maxlength: 100 } },
];
const formItems = computed<FormItemConfig[]>(() => [
  {
    field: "code",
    label: "角色编码",
    required: true,
    disabled: builtinEditing.value,
    props: { maxlength: 64 },
    tooltip:
      "以字母开头，只能使用字母、数字、点、下划线和连字符。内置角色编码不可修改。",
    rules: {
      validator: (_rule, value) =>
        typeof value === "string" &&
        /^[a-zA-Z][a-zA-Z0-9_.-]{0,63}$/.test(value)
          ? true
          : new Error("角色编码格式不正确"),
      trigger: ["input", "blur"],
    },
  },
  {
    field: "name",
    label: "角色名称",
    required: true,
    props: { maxlength: 100 },
    rules: {
      validator: (_rule, value) =>
        typeof value === "string" &&
        value.trim().length > 0 &&
        value.trim().length <= 100
          ? true
          : new Error("请输入角色名称"),
      trigger: ["input", "blur"],
    },
  },
  {
    field: "description",
    label: "描述",
    type: "textarea",
    defaultValue: "",
    span: 24,
    props: { maxlength: 500, showCount: true },
  },
]);
const columns: ColumnConfig[] = [
  { prop: "code", label: "角色编码", minWidth: 150 },
  { prop: "name", label: "角色名称", minWidth: 150 },
  { prop: "description", label: "描述", minWidth: 220 },
  {
    prop: "builtin",
    label: "类型",
    width: 100,
    formatter: (_row, _column, value) => (value ? "内置" : "自定义"),
  },
  {
    type: "action",
    label: "操作",
    width: 140,
    actions: [
      {
        label: "编辑",
        onClick: (row) => {
          builtinEditing.value = Boolean(row.builtin);
          void page.value?.openEditDialog(row);
        },
      },
      {
        label: "删除",
        type: "danger",
        show: (row) => !row.builtin,
        onClick: (row) => page.value?.handleDelete(row.id),
      },
    ],
  },
];
const api: CrudApi = {
  page: async ({ pageNum, pageSize, ...filters }) => {
    const result = await management.getRoles({
      ...filters,
      page: pageNum,
      pageSize,
    });
    return { data: { records: result.items, total: result.total } };
  },
  detail: async (id) => ({ data: await management.getRole(id) }),
  create: (data) =>
    management.createRole({
      code: data.code,
      name: data.name,
      description: data.description ?? "",
    }),
  update: (id, data) =>
    management.updateRole(id, {
      code: data.code,
      name: data.name,
      description: data.description ?? "",
    }),
  delete: (id) => management.deleteRole(id),
};
</script>

<template>
  <CrudListPage
    ref="page"
    :api="api"
    :columns="columns"
    :search-items="searchItems"
    :form-items="formItems"
    :show-add="false"
    add-title="新增角色"
    edit-title="编辑角色"
  >
    <template #toolbar-left>
      <NButton
        type="primary"
        @click="
          builtinEditing = false;
          page?.openAddDialog();
        "
      >
        新增角色
      </NButton>
    </template>
  </CrudListPage>
</template>

<style scoped>
.page-heading h1 {
  margin: 0 0 6px;
  font-size: 24px;
}
.page-heading p {
  margin: 0;
  color: var(--text-muted);
}
</style>
