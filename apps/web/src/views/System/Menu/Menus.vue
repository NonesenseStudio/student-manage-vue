<script setup lang="ts">
import {
  computed,
  defineComponent,
  h,
  ref,
  shallowRef,
  type PropType,
} from "vue";
import { NButton, NIcon, NSelect, NSpace, useMessage } from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  CrudApi,
  CrudRecord,
  FormItemConfig,
} from "@/components/CrudListPage/types";
import {
  createMenu,
  deleteMenu,
  getMenuTree,
  updateMenu,
  type MenuInput,
} from "@/api/menus";
import { componentOptions, menuPages } from "@/router/menuPages";
import { menuIcon } from "@/router/menuIcons";
import IconPicker from "./IconPicker.vue";
import { useNavigationStore } from "@/stores/navigation";
import { useAuthStore } from "@/stores/auth";
import { isPermission } from "../../../../../../shared/permissions";
import {
  menuPermission,
  isFixedMenu,
  type Menu,
  type MenuTree,
} from "../../../../../../shared/menu";

const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const menus = shallowRef<Menu[]>([]);
const editing = ref<string | null>(null);
const navigation = useNavigationStore();
const auth = useAuthStore();
const message = useMessage();
const menusById = computed(
  () => new Map(menus.value.map((menu) => [menu.id, menu])),
);

const parentOptions = computed(() => {
  return menus.value.flatMap((menu) => {
    if (menu.type === "button") return [];
    const titles: string[] = [];
    for (
      let current: Menu | undefined = menu;
      current;
      current = menusById.value.get(current.parentId ?? "")
    ) {
      if (current.id === editing.value) return [];
      titles.unshift(current.title);
    }
    return [{ label: titles.join(" / "), value: menu.id, menuType: menu.type }];
  });
});

const ParentSelect = defineComponent({
  props: {
    modelValue: String,
    formData: Object as PropType<CrudRecord>,
  },
  emits: ["update:modelValue"],
  setup(props, { emit }) {
    return () => {
      const parentType = props.formData?.type === "button" ? "page" : "group";
      const options = parentOptions.value
        .filter((option) => option.menuType === parentType)
        .map(({ label, value }) => ({ label, value }));
      return h(NSelect, {
        value: options.some((option) => option.value === props.modelValue)
          ? props.modelValue
          : null,
        options,
        filterable: true,
        clearable: true,
        placeholder: parentType === "page" ? "请选择所属页面" : "顶级菜单",
        "onUpdate:value": (value) => emit("update:modelValue", value),
      });
    };
  },
});

const PermissionPreview = defineComponent({
  props: { formData: Object as PropType<CrudRecord> },
  setup(props) {
    return () => {
      const permission = menuPermission(props.formData?.component ?? "");
      return h("span", permission ?? "请先选择组件");
    };
  },
});
const isPage = (row: CrudRecord) => row.type === "page";
const isButton = (row: CrudRecord) => row.type === "button";
const isLink = (row: CrudRecord) => !isButton(row);
const typeLabels = { group: "目录", page: "页面", button: "按钮" };

const formItems = computed<FormItemConfig[]>(() => [
  {
    field: "title",
    label: "菜单名称",
    required: true,
    props: { maxlength: 80 },
  },
  {
    field: "type",
    label: "菜单类型",
    type: "select",
    defaultValue: "page",
    required: true,
    options: [
      { label: "页面", value: "page" },
      { label: "目录", value: "group" },
      { label: "按钮", value: "button" },
    ],
  },
  {
    field: "parentId",
    label: "上级菜单",
    type: "custom",
    component: ParentSelect,
    passFormData: true,
  },
  {
    field: "icon",
    label: "图标",
    visible: isLink,
    type: "custom",
    component: IconPicker,
  },
  {
    field: "name",
    label: "路由名称",
    visible: isPage,
    required: true,
    tooltip: "以小写字母开头，可使用小写字母、数字、下划线和连字符。",
    rules: patternRule(/^[a-z][a-z0-9_-]{0,63}$/, "路由名称格式不正确"),
    props: { maxlength: 64 },
  },
  {
    field: "path",
    label: "路由地址",
    visible: isPage,
    required: true,
    placeholder: "/teachers/list",
    rules: patternRule(
      /^\/[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/,
      "请输入以 / 开头的页面地址",
    ),
    props: { maxlength: 200 },
  },
  {
    field: "component",
    label: "页面组件",
    visible: isPage,
    type: "select",
    required: true,
    span: 24,
    options: componentOptions,
    props: { filterable: true },
  },
  {
    field: "layout",
    label: "页面布局",
    visible: isPage,
    type: "select",
    required: true,
    defaultValue: "main",
    options: [
      { label: "主布局", value: "main" },
      { label: "空白布局", value: "blank" },
    ],
  },
  {
    field: "pagePermission",
    label: "权限标识",
    visible: isPage,
    type: "custom",
    component: PermissionPreview,
    passFormData: true,
  },
  {
    field: "permission",
    label: "权限标识",
    visible: isButton,
    required: true,
    span: 24,
    placeholder: "例如 system:user:add",
    props: { maxlength: 100 },
    rules: {
      validator: (_rule, value) =>
        isPermission(value)
          ? true
          : new Error("请按模块:资源:操作填写权限标识"),
      trigger: ["input", "blur"],
    },
  },
  {
    field: "sort",
    label: "排序",
    type: "number",
    required: true,
    defaultValue: 0,
    props: { min: 0, max: 9999, precision: 0 },
    tooltip: "同级菜单按数值从小到大排列。",
  },
  {
    field: "enabled",
    label: "启用",
    type: "switch",
    defaultValue: true,
    tooltip: "停用后该项及其子项的权限失效。",
  },
  {
    field: "hidden",
    label: "隐藏于侧栏",
    visible: isLink,
    type: "switch",
    defaultValue: false,
    tooltip: "有权限的账号仍可通过地址访问。",
  },
]);

function patternRule(pattern: RegExp, error: string) {
  return {
    validator: (_rule: unknown, value: unknown) =>
      typeof value === "string" && pattern.test(value)
        ? true
        : new Error(error),
    trigger: ["input", "blur"],
  };
}

const columns: ColumnConfig[] = [
  {
    prop: "title",
    label: "菜单名称",
    minWidth: 160,
    render(row) {
      const icon = row.icon ? menuIcon(row.icon) : null;
      return h(NSpace, { align: "center", size: 6 }, () => [
        icon ? h(NIcon, null, () => h(icon)) : null,
        row.title,
      ]);
    },
  },
  {
    prop: "type",
    label: "菜单类型",
    align: "center",
    width: 100,
    formatter: (_row, _column, value: Menu["type"]) => typeLabels[value],
  },
  { prop: "path", label: "路由地址", minWidth: 150 },
  {
    prop: "permission",
    label: "权限标识",
    minWidth: 175,
    formatter: (_row, _column, value: Menu["permission"]) => value ?? "—",
  },
  { prop: "sort", label: "排序", align: "center", width: 100 },
  {
    prop: "enabled",
    label: "状态",
    width: 125,
    formatter: (row) => {
      if (!row.enabled) return "已停用";
      for (
        let parent = menusById.value.get(row.parentId);
        parent;
        parent = menusById.value.get(parent.parentId ?? "")
      ) {
        if (!parent.enabled) return "上级菜单已停用";
      }
      if (row.component && !menuPages.has(row.component)) return "组件不可用";
      return row.hidden ? "已隐藏" : "已启用";
    },
  },
  {
    type: "action",
    label: "操作",
    width: 120,
    align: "center",
    actions: [
      {
        label: "编辑",
        type: "primary",
        show: (row) =>
          !isFixedMenu(row.id) && auth.hasPermission("system:menu:edit"),
        onClick(row) {
          editing.value = row.id;
          void page.value?.openEditDialog(row);
        },
      },
      {
        label: "删除",
        type: "danger",
        show: (row) =>
          !isFixedMenu(row.id) && auth.hasPermission("system:menu:remove"),
        onClick: (row) => page.value?.handleDelete(row.id),
      },
    ],
  },
];

function input(data: CrudRecord): MenuInput {
  const parentType = data.type === "button" ? "page" : "group";
  const parent = parentOptions.value.find(
    (option) =>
      option.value === data.parentId && option.menuType === parentType,
  );
  return {
    parentId: parent?.value ?? null,
    type: data.type,
    title: data.title,
    name: data.name ?? null,
    path: data.path ?? null,
    component: data.component ?? null,
    layout: data.layout ?? null,
    icon: data.icon ?? null,
    sort: data.sort,
    enabled: data.enabled,
    hidden: data.hidden ?? false,
    permission:
      data.type === "button"
        ? data.permission
        : data.component
          ? menuPermission(data.component)
          : null,
  };
}

async function refreshSidebar() {
  try {
    await Promise.all([navigation.refresh(), auth.refreshSession()]);
  } catch {
    message.warning("菜单已保存，侧栏更新失败。可刷新页面重试。");
  }
}

const api: CrudApi = {
  async list() {
    const tree = await getMenuTree();
    function flatten(nodes: MenuTree[]): Menu[] {
      return nodes.flatMap((node) => [node, ...flatten(node.children ?? [])]);
    }
    menus.value = flatten(tree);
    return { data: tree };
  },
  detail: async (_id, row?: CrudRecord) => ({
    data: {
      ...row,
      enabled: Boolean(row?.enabled),
      hidden: Boolean(row?.hidden),
    },
  }),
  async create(data) {
    await createMenu(input(data));
    await refreshSidebar();
  },
  async update(id, data) {
    await updateMenu(id, input(data));
    await refreshSidebar();
  },
  async delete(id) {
    await deleteMenu(id);
    await refreshSidebar();
  },
};

function openAdd() {
  editing.value = null;
  page.value?.openAddDialog();
}
</script>

<template>
  <CrudListPage
    ref="page"
    :api="api"
    :columns="columns"
    :form-items="formItems"
    :pagination="false"
    auto-expand-tree
    show-expand-toggle
    :show-add="false"
    add-title="新增菜单"
    edit-title="编辑菜单"
    delete-content="确定删除此项？它对应的角色授权也会移除。"
  >
    <template #toolbar-left>
      <NButton
        v-if="auth.hasPermission('system:menu:add')"
        type="primary"
        @click="openAdd"
      >
        新增菜单
      </NButton>
    </template>
    <template #action="{ row }">
      <span v-if="isFixedMenu(row.id)">系统固定</span>
    </template>
  </CrudListPage>
</template>
