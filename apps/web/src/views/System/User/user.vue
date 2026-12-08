<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import { NButton } from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  CrudApi,
  FormItemConfig,
  SearchItemConfig,
} from "@/components/CrudListPage/types";
import * as management from "@/api/management";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const roles = shallowRef<management.Role[]>([]);
const loadingRoles = ref(false);
const editing = ref(false);
const identityOptions = [
  { label: "管理员", value: "admin" },
  { label: "教师", value: "teacher" },
  { label: "学生", value: "student" },
];
const identityLabel: Record<string, string> = {
  admin: "管理员",
  teacher: "教师",
  student: "学生",
};
const searchItems: SearchItemConfig[] = [
  { field: "username", label: "用户名", props: { maxlength: 64 } },
  {
    field: "role",
    label: "人员身份",
    type: "select",
    options: identityOptions,
  },
  {
    field: "disabled",
    label: "账号状态",
    type: "select",
    options: [
      { label: "启用", value: "0" },
      { label: "停用", value: "1" },
    ],
  },
];
const formItems = computed<FormItemConfig[]>(() => [
  {
    field: "username",
    label: "用户名",
    required: true,
    props: { maxlength: 64 },
    tooltip: "只能使用字母、数字、点、下划线和连字符。",
    rules: {
      validator: (_rule, value) =>
        typeof value === "string" && /^[a-zA-Z0-9_.-]{1,64}$/.test(value.trim())
          ? true
          : new Error("用户名格式不正确"),
      trigger: ["input", "blur"],
    },
  },
  {
    field: "role",
    label: "人员身份",
    type: "select",
    options: identityOptions,
    required: true,
    disableOnEdit: true,
    defaultValue: "student",
  },
  {
    field: "password",
    label: "密码",
    required: !editing.value,
    props: { type: "password", showPasswordOn: "click", maxlength: 1024 },
    tooltip:
      "新增时必填；编辑时留空则保持原密码。重置密码后该账号需要重新登录。",
    rules: {
      required: !editing.value,
      validator: (_rule, value) =>
        !value
          ? editing.value
            ? true
            : new Error("请输入密码")
          : typeof value === "string" &&
              new TextEncoder().encode(value).byteLength <= 1024
            ? true
            : new Error("密码不能超过 1024 字节"),
      trigger: ["input", "blur"],
    },
  },
  {
    field: "disabled",
    label: "停用账号",
    type: "switch",
    defaultValue: false,
    tooltip: "停用后该账号无法登录，且已有会话立即失效。",
  },
  {
    field: "roleIds",
    label: "权限角色",
    type: "select",
    defaultValue: [],
    options: roles.value.map((role) => ({
      label: `${role.name} (${role.code})`,
      value: role.id,
    })),
    props: { multiple: true, filterable: true },
    span: 24,
    tooltip: "角色关联尚不授予菜单或操作权限。",
  },
]);
const columns: ColumnConfig[] = [
  { prop: "username", label: "用户名", minWidth: 180 },
  {
    prop: "role",
    label: "人员身份",
    width: 120,
    formatter: (_row, _column, value) => identityLabel[value] ?? value,
  },
  {
    prop: "disabled",
    label: "账号状态",
    width: 120,
    formatter: (_row, _column, value) => (value ? "已停用" : "启用"),
  },
  {
    type: "action",
    label: "操作",
    width: 140,
    actions: [
      {
        label: "编辑",
        onClick: (row) => {
          void openEdit(row);
        },
      },
      {
        label: "删除",
        type: "danger",
        show: (row) => row.id !== auth.user?.id,
        onClick: (row) => page.value?.handleDelete(row.id),
      },
    ],
  },
];
async function prepareRoles() {
  if (loadingRoles.value) return false;
  loadingRoles.value = true;
  try {
    roles.value = await management.getAllRoles();
    return true;
  } catch {
    return false;
  } finally {
    loadingRoles.value = false;
  }
}
async function openAdd() {
  if (await prepareRoles()) {
    editing.value = false;
    page.value?.openAddDialog();
  }
}
async function openEdit(row: Record<string, unknown>) {
  if (await prepareRoles()) {
    editing.value = true;
    await page.value?.openEditDialog(row);
  }
}
const api: CrudApi = {
  page: async ({ pageNum, pageSize, ...filters }) => {
    const params = Object.fromEntries(
      Object.entries(filters).filter(
        ([, value]) => value !== null && value !== undefined && value !== "",
      ),
    );
    const result = await management.getUsers({
      ...params,
      page: pageNum,
      pageSize,
    });
    return { data: { records: result.items, total: result.total } };
  },
  detail: async (id) => {
    const user = await management.getUser(id);
    return {
      data: {
        ...user,
        disabled: Boolean(user.disabled),
        roleIds: user.roles.map((role) => role.id),
      },
    };
  },
  create: async (data) => {
    if (!data.password) throw new Error("请输入密码");
    return management.createUser({
      username: data.username,
      password: data.password,
      role: data.role,
      disabled: data.disabled,
      roleIds: data.roleIds ?? [],
    });
  },
  update: (id, data) =>
    management.updateUser(id, {
      username: data.username,
      disabled: data.disabled,
      roleIds: data.roleIds ?? [],
      ...(data.password ? { password: data.password } : {}),
    }),
  delete: (id) => management.deleteUser(id),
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
    add-title="新增用户"
    edit-title="编辑用户"
    delete-content="删除账号也会删除其关联的教师或学生档案及会话。确定删除吗？"
  >
    <template #toolbar-left>
      <NButton type="primary" :loading="loadingRoles" @click="openAdd">
        新增用户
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
