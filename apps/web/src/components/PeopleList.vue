<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { NButton, NCard, NInput, NFormItem, NMenu, NModal } from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  CrudApi,
  CrudRecord,
  FormItemConfig,
  SearchItemConfig,
} from "@/components/CrudListPage/types";
import * as people from "@/api/people";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const classes = shallowRef<people.SchoolClass[]>([]);
const classKey = ref<number | "all">("all");
const selectedClass = computed(() =>
  classes.value.find((item) => item.id === classKey.value),
);
const roleOptions = shallowRef<{ label: string; value: string }[]>([]);
const classOptions = computed(() =>
  classes.value.map((item) => ({
    label: item.archivedYear === null ? item.name : item.name + "（已归档）",
    value: item.id,
  })),
);
const activeClasses = computed(() =>
  classOptions.value.map((option, index) => ({
    ...option,
    disabled: classes.value[index].archivedYear !== null,
  })),
);
const classMenu = computed(() => [
  { key: "all", label: "全部用户" },
  ...classOptions.value.map(({ value, label }) => ({ key: value, label })),
]);
const identities = [
  { label: "教师", value: "teacher" },
  { label: "学生", value: "student" },
];
const pending = shallowRef<{ id: string; username: string } | null>(null);
const resetting = ref(false);
const credentials = shallowRef<people.Credentials | null>(null);

async function loadOptions() {
  try {
    const [result, roles] = await Promise.all([
      people.getClasses(),
      people.getCustomRoleOptions(),
    ]);
    classes.value = result.items;
    roleOptions.value = roles.map(({ id, name }) => ({
      label: name,
      value: id,
    }));
    return true;
  } catch {
    return false;
  }
}
onMounted(() => {
  void loadOptions();
});

const searchItems = computed<SearchItemConfig[]>(() => [
  { field: "keyword", label: "姓名或登录名", props: { maxlength: 100 } },
  { field: "role", label: "身份", type: "select", options: identities },
  {
    field: "disabled",
    label: "账号状态",
    type: "select",
    options: [
      { label: "已启用", value: 0 },
      { label: "已停用", value: 1 },
    ],
  },
]);

const form = computed<FormItemConfig[]>(() => [
  { field: "name", label: "姓名", required: true, props: { maxlength: 100 } },
  {
    field: "role",
    label: "身份",
    type: "select",
    required: true,
    defaultValue: "student",
    options: identities,
    disableOnEdit: true,
  },
  {
    field: "username",
    label: "登录名",
    required: true,
    disableOnEdit: true,
    props: { maxlength: 64 },
    rules: {
      validator: (_rule, value) =>
        typeof value === "string" && /^[a-zA-Z0-9_.-]{1,64}$/.test(value.trim())
          ? true
          : new Error("登录名只能使用字母、数字、点、下划线和连字符"),
      trigger: ["input", "blur"],
    },
  },
  {
    field: "classId",
    label: "所属班级",
    type: "select",
    required: true,
    options: activeClasses.value,
    props: { filterable: true },
    visible: (row) => row.role === "student",
  },
  {
    field: "teachingClassIds",
    label: "任课班级",
    type: "select",
    span: 24,
    options: activeClasses.value,
    props: { filterable: true, multiple: true },
    defaultValue: [],
    visible: (row) => row.role === "teacher",
  },
  {
    field: "roleIds",
    label: "附加角色",
    type: "select",
    span: 24,
    options: roleOptions.value,
    props: { filterable: true, multiple: true },
    defaultValue: [],
    visible: (row) => row.role === "teacher" && roleOptions.value.length > 0,
  },
  {
    field: "disabled",
    label: "停用账号",
    type: "switch",
    defaultValue: false,
    visible: (_data, { isEdit }) => isEdit,
    tooltip: "停用后账号无法登录，已有会话立即失效。",
  },
]);

const columns: ColumnConfig[] = [
  {
    prop: "name",
    label: "姓名",
    minWidth: 160,
    formatter: (_row, _column, value) => value ?? "待补档",
  },
  { prop: "username", label: "登录名", minWidth: 150 },
  {
    prop: "role",
    label: "身份",
    width: 85,
    formatter: (_row, _column, role) => (role === "student" ? "学生" : "教师"),
  },
  { prop: "className", label: "所属班级", minWidth: 120 },
  {
    prop: "disabled",
    label: "账号状态",
    width: 100,
    formatter: (_row, _column, value) => (value ? "已停用" : "已启用"),
  },
  {
    type: "action",
    label: "操作",
    width: 175,
    actions: [
      {
        label: "编辑",
        type: "primary",
        show: () => auth.hasPermission("system:user:edit"),
        async onClick(row) {
          if (await loadOptions()) await page.value?.openEditDialog(row);
        },
      },
      {
        label: "重置密码",
        show: () => auth.hasPermission("system:user:resetPwd"),
        onClick: (row) => {
          pending.value = { id: row.id, username: row.username };
        },
      },
    ],
  },
];

function profile(data: CrudRecord) {
  return data.role === "student"
    ? { name: data.name, classId: data.classId }
    : {
        name: data.name,
        teachingClassIds: data.teachingClassIds,
        roleIds: data.roleIds,
      };
}

const api: CrudApi = {
  page: async ({ pageNum, pageSize, ...filters }) => {
    const result = await people.getPeople({
      ...filters,
      classId: classKey.value === "all" ? null : classKey.value,
      page: pageNum,
      pageSize,
    });
    return { data: { records: result.items, total: result.total } };
  },
  detail: async (id) => {
    const person = await people.getPerson(id);
    return { data: { ...person, disabled: Boolean(person.disabled) } };
  },
  async create(data) {
    credentials.value = await people.createPerson({
      ...profile(data),
      username: data.username,
      role: data.role,
    });
  },
  update: (id, data) =>
    people.updatePerson(id, {
      ...profile(data),
      disabled: data.disabled,
    }),
};

async function openAdd() {
  if (!(await loadOptions())) return;
  const selected = selectedClass.value;
  if (selected && selected.archivedYear !== null) return;
  page.value?.openAddDialog(
    selected ? { classId: selected.id, teachingClassIds: [selected.id] } : {},
  );
}

function selectClass(key: string | number) {
  if (key !== "all" && typeof key !== "number") return;
  if (key === classKey.value) return;
  classKey.value = key;
  page.value?.setSearchParams({});
}

async function resetPassword() {
  if (!pending.value || resetting.value) return false;
  resetting.value = true;
  try {
    credentials.value = await people.resetPersonPassword(pending.value.id);
    pending.value = null;
  } catch {
    return false;
  } finally {
    resetting.value = false;
  }
  return false;
}
</script>

<template>
  <CrudListPage
    ref="page"
    :api="api"
    :columns="columns"
    :form-items="form"
    :search-items="searchItems"
    has-sider
    :sider-width="200"
    :show-add="false"
    add-title="新增用户"
    edit-title="编辑用户"
  >
    <template #aside>
      <NCard title="班级" size="small">
        <nav class="class-menu" aria-label="按班级筛选用户">
          <NMenu
            :options="classMenu"
            :value="classKey"
            @update:value="selectClass"
          />
        </nav>
      </NCard>
    </template>
    <template #toolbar-left>
      <NButton
        v-if="auth.hasPermission('system:user:add')"
        type="primary"
        :disabled="selectedClass?.archivedYear != null"
        @click="openAdd"
        >新增用户</NButton
      >
    </template>
  </CrudListPage>
  <NModal
    :show="!!pending"
    preset="dialog"
    title="重置密码"
    :content="
      '确认重置 ' + (pending?.username ?? '') + ' 的密码？该账号需要重新登录。'
    "
    positive-text="重置密码"
    negative-text="取消"
    :loading="resetting"
    :closable="!resetting"
    :mask-closable="false"
    @positive-click="resetPassword"
    @negative-click="pending = null"
    @close="pending = null"
  />
  <NModal
    :show="!!credentials"
    preset="card"
    title="登录凭据"
    :mask-closable="false"
    style="width: min(480px, calc(100vw - 24px))"
    @update:show="
      (value) => {
        if (!value) credentials = null;
      }
    "
  >
    <p>临时密码仅在此处显示。请交给账号本人，首次登录时需要修改。</p>
    <NFormItem label="登录名"
      ><NInput :value="credentials?.username" readonly
    /></NFormItem>
    <NFormItem label="临时密码"
      ><NInput :value="credentials?.password" readonly
    /></NFormItem>
    <template #footer
      ><NButton type="primary" @click="credentials = null"
        >关闭</NButton
      ></template
    >
  </NModal>
</template>

<style scoped>
.class-menu {
  max-height: 60vh;
  overflow-y: auto;
}

@media (max-width: 600px) {
  .class-menu {
    max-height: 240px;
  }
}
</style>
