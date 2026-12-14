<script setup lang="ts">
import {
  computed,
  defineComponent,
  h,
  ref,
  shallowRef,
  type PropType,
} from "vue";
import { NButton, NTree, type TreeOption } from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  CrudApi,
  CrudRecord,
  FormItemConfig,
  SearchItemConfig,
} from "@/components/CrudListPage/types";
import * as management from "@/api/management";
import { useAuthStore } from "@/stores/auth";
import { getMenuTree } from "@/api/menus";
import type { MenuTree } from "../../../../../../shared/menu";

const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const auth = useAuthStore();
const builtinEditing = ref(false);
const menus = shallowRef<MenuTree[]>([]);
const loadingMenus = ref(false);
function toOptions(nodes: MenuTree[]): TreeOption[] {
  return nodes.map((menu) => ({
    key: menu.id,
    label: menu.title + (menu.enabled ? "" : "（已停用）"),
    children: menu.children?.length ? toOptions(menu.children) : undefined,
  }));
}
const permissionTree = computed(() => toOptions(menus.value));
const MenuPermissionTree = defineComponent({
  props: { modelValue: Array as PropType<string[]> },
  emits: ["update:modelValue"],
  setup(props, { emit }) {
    return () => {
      const selected = new Set(props.modelValue ?? []);
      const pages: string[] = [],
        buttons: string[] = [];
      let sensitive = false;
      function visit(items: MenuTree[]) {
        for (const m of items) {
          if (!m.enabled) continue;
          if (selected.has(m.id)) {
            if (m.type === "page") pages.push(m.title);
            if (m.type === "button") buttons.push(m.title);
            if (
              m.permission?.match(
                /^system:(role|menu|user):(edit|add|remove|resetPwd|export)$/,
              )
            )
              sensitive = true;
          }
          visit(m.children ?? []);
        }
      }
      visit(menus.value);
      return h("div", [
        h("div", "已授权页面：" + (pages.join("、") || "无")),
        h("div", "已授权操作：" + (buttons.join("、") || "无")),
        sensitive
          ? h("strong", "包含账号、数据导出或权限管理操作，请核对授权范围。")
          : null,
        h(NTree, {
          class: "role-menu-tree",
          data: permissionTree.value,
          checkedKeys: props.modelValue ?? [],
          checkable: true,
          cascade: false,
          checkOnClick: true,
          defaultExpandAll: true,
          "onUpdate:checkedKeys": (keys) => emit("update:modelValue", keys),
        }),
      ]);
    };
  },
});

async function openRole(row?: CrudRecord) {
  if (loadingMenus.value) return;
  loadingMenus.value = true;
  try {
    menus.value = await getMenuTree();
    builtinEditing.value = Boolean(row?.builtin);
    if (row) await page.value?.openEditDialog(row);
    else page.value?.openAddDialog();
  } catch {
    // The API client displays the request error.
  } finally {
    loadingMenus.value = false;
  }
}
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
  {
    field: "menuIds",
    label: "菜单权限",
    type: "custom",
    component: MenuPermissionTree,
    defaultValue: [],
    span: 24,
    tooltip: "页面入口和按钮操作可分别勾选。",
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
    align: "center",
    actions: [
      {
        label: "编辑",
        type: "primary",
        show: () => auth.hasPermission("system:role:edit"),
        onClick: (row) => void openRole(row),
      },
      {
        label: "删除",
        type: "danger",
        show: (row) => !row.builtin && auth.hasPermission("system:role:remove"),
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
      menuIds: data.menuIds ?? [],
    }),
  update: (id, data) =>
    management.updateRole(id, {
      version: data.version,
      code: data.code,
      name: data.name,
      description: data.description ?? "",
      menuIds: data.menuIds ?? [],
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
        v-if="auth.hasPermission('system:role:add')"
        type="primary"
        :loading="loadingMenus"
        @click="openRole()"
      >
        新增角色
      </NButton>
    </template>
  </CrudListPage>
</template>

<style scoped>
.role-menu-tree {
  width: 100%;
  max-height: 260px;
  overflow: auto;
}
</style>
