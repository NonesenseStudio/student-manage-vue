<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import {
  NButton,
  NCard,
  NInput,
  NFormItem,
  NMenu,
  NModal,
  NSelect,
  NText,
  useMessage,
} from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import YearPicker from "@/components/SchoolYearPicker.vue";
import { apiClient } from "@/api/client";
import type {
  ColumnConfig,
  CrudApi,
  CrudRecord,
  FormItemConfig,
  SearchItemConfig,
} from "@/components/CrudListPage/types";
import * as people from "@/api/people";
import { useAuthStore } from "@/stores/auth";

import StudentBatch from "./StudentBatch.vue";
const details = ref<{
  title: string;
  items: { role: string; title: string; type: string }[];
  classes: string[];
} | null>(null);
async function inspectUser(row: CrudRecord) {
  try {
    const [account, grants] = await Promise.all([
      people.getPerson(row.id),
      apiClient.get("/users/" + encodeURIComponent(row.id) + "/grants"),
    ]);
    details.value = {
      title:
        (account.name ?? account.username) +
        "（" +
        account.username +
        "）" +
        (account.disabled ? " · 已停用" : ""),
      items: grants.data.items,
      classes: classes.value
        .filter(
          (c) =>
            c.id === account.classId ||
            account.teachingClassIds?.includes(c.id) ||
            c.headTeacherId === row.id,
        )
        .map((c) => c.name + (c.headTeacherId === row.id ? "（班主任）" : "")),
    };
  } catch {}
}
const filtersApplied = shallowRef<Record<string, unknown>>({});
const auth = useAuthStore();
const message = useMessage();
type CourseAssignment = {
  academicYear: number;
  term: number;
  classId: number;
  subjectId: number;
  teacherId: string;
};
type TeachingData = {
  teachers: { id: string; version: number }[];
  academicYear: number;
  subjects: { id: number; name: string; enabled: number }[];
  assignments: CourseAssignment[];
};
const teachingData = shallowRef<TeachingData | null>(null);
const teachingTeacher = shallowRef<{ id: string; name: string } | null>(null);
const teachingYear = ref<number | null>(null);
const teachingTerm = ref(1);
const teachingSubject = ref<number | null>(null);
const teachingClasses = ref<number[]>([]);
const teachingLoading = ref(false);
const subjectOptions = computed(() =>
  (teachingData.value?.subjects ?? [])
    .filter((s) => s.enabled)
    .map((s) => ({ label: s.name, value: s.id })),
);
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

function syncTeachingClasses() {
  const active = new Set(
    classes.value.filter((c) => c.archivedYear === null).map((c) => c.id),
  );
  teachingClasses.value = (teachingData.value?.assignments ?? [])
    .filter(
      (a) =>
        a.teacherId === teachingTeacher.value?.id &&
        a.academicYear === teachingYear.value &&
        a.term === teachingTerm.value &&
        a.subjectId === teachingSubject.value &&
        active.has(a.classId),
    )
    .map((a) => a.classId);
}
watch([teachingYear, teachingTerm, teachingSubject], syncTeachingClasses);

async function openTeaching(row: CrudRecord) {
  if (teachingLoading.value) return;
  teachingLoading.value = true;
  try {
    const [result, loaded] = await Promise.all([
      apiClient.get<TeachingData>("/teaching/assignment", {
        params: { teacherId: row.id },
      }),
      loadOptions(),
    ]);
    if (!loaded) return;
    teachingData.value = result.data;
    teachingTeacher.value = { id: row.id, name: row.name ?? row.username };
    teachingYear.value = result.data.academicYear;
    teachingTerm.value = 1;
    teachingSubject.value = null;
    teachingClasses.value = [];
  } catch {
    /* Request errors are handled by the API client. */
  } finally {
    teachingLoading.value = false;
  }
}

async function saveTeaching() {
  if (!teachingTeacher.value || teachingLoading.value) return false;
  if (teachingYear.value === null || teachingSubject.value === null) {
    message.warning("请选择学年和科目。");
    return false;
  }
  teachingLoading.value = true;
  try {
    await apiClient.put(
      `/teaching/teacher-assignments/${encodeURIComponent(teachingTeacher.value.id)}`,
      {
        academicYear: teachingYear.value,
        term: teachingTerm.value,
        subjectId: teachingSubject.value,
        classIds: teachingClasses.value,
        version: teachingData.value?.teachers.find(
          (t) => t.id === teachingTeacher.value?.id,
        )?.version,
      },
    );
    teachingTeacher.value = null;
    message.success("任课配置已保存。");
    await page.value?.refresh();
  } catch {
    /* Request errors are handled by the API client. */
  } finally {
    teachingLoading.value = false;
  }
  return false;
}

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
  ...identities.flatMap(({ label, value }) =>
    [false, true].map((isEdit) => ({
      field: "username",
      label: `登录名（${label === "学生" ? "学号" : "工号"}）`,
      required: true,
      disableOnEdit: true,
      props: { maxlength: 64, inputmode: "numeric" },
      visible: (row: CrudRecord, context: { isEdit: boolean }) =>
        row.role === value && context.isEdit === isEdit,
      rules: isEdit
        ? undefined
        : {
            validator: (_rule: unknown, username: unknown) =>
              typeof username === "string" && /^[0-9]{1,64}$/.test(username)
                ? true
                : new Error("请输入 1 至 64 位数字"),
            trigger: ["input", "blur"] as ("input" | "blur")[],
          },
    })),
  ),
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
    width: 300,
    actions: [
      {
        label: "详情",
        type: "primary",
        show: () => auth.user?.role === "admin",
        onClick: (row) => void inspectUser(row),
      },
      {
        label: "配置任课",
        type: "primary",
        show: (row) =>
          row.role === "teacher" &&
          auth.user?.role === "admin" &&
          auth.hasPermission("school:assignment:list") &&
          auth.hasPermission("school:assignment:edit"),
        onClick: (row) => void openTeaching(row),
      },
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

        roleIds: data.roleIds,
      };
}

const api: CrudApi = {
  page: async ({ pageNum, pageSize, ...filters }) => {
    filtersApplied.value = filters;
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
      version: data.version,
    }),
};

async function openAdd() {
  if (!(await loadOptions())) return;
  const selected = selectedClass.value;
  if (selected && selected.archivedYear !== null) return;
  page.value?.openAddDialog(selected ? { classId: selected.id } : {});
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
      <NCard
        title="班级"
        size="small"
        class="class-card"
        content-style="min-height: 0; overflow-y: auto;"
      >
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
      <StudentBatch
        v-if="auth.user?.role === 'admin'"
        :classes="classes"
        :selected="selectedClass"
        :filters="filtersApplied"
        @refresh="page?.refresh()"
      />
    </template>
  </CrudListPage>
  <NModal
    :show="!!details"
    preset="card"
    :title="details?.title"
    style="width: min(560px, 94vw)"
    @close="details = null"
  >
    <p>关联班级：{{ details?.classes.join("、") || "无" }}</p>
    <strong>角色授权</strong>
    <p>实际访问还受账号状态、身份和班级范围限制。</p>
    <div style="max-height: 45vh; overflow: auto">
      <p v-if="!details?.items.length">暂无页面或操作授权</p>
      <p v-for="(item, i) in details?.items" :key="i">
        {{ item.role }} · {{ item.type === "page" ? "页面" : "操作" }} ·
        {{ item.title }}
      </p>
    </div>
  </NModal>
  <NModal
    :show="!!teachingTeacher"
    preset="dialog"
    :title="`配置任课：${teachingTeacher?.name ?? ''}`"
    positive-text="保存"
    negative-text="取消"
    :loading="teachingLoading"
    :mask-closable="false"
    :closable="!teachingLoading"
    @positive-click="saveTeaching"
    @negative-click="teachingTeacher = null"
    @close="teachingTeacher = null"
  >
    <NFormItem label="学年起始年份"
      ><YearPicker v-model="teachingYear"
    /></NFormItem>
    <NFormItem label="学期"
      ><NSelect
        v-model:value="teachingTerm"
        :options="[
          { label: '上学期', value: 1 },
          { label: '下学期', value: 2 },
        ]"
    /></NFormItem>
    <NFormItem label="科目"
      ><NSelect
        v-model:value="teachingSubject"
        :options="subjectOptions"
        placeholder="选择科目"
    /></NFormItem>
    <NFormItem label="任课班级"
      ><NSelect
        v-model:value="teachingClasses"
        :options="activeClasses"
        multiple
        filterable
        placeholder="选择一个或多个班级"
    /></NFormItem>
    <NText depth="3"
      >保存将更新该教师在所选学年、学期和科目的在用班级。已有课表的任课须先移除课表才能取消。</NText
    >
    <p>
      <NText depth="3">个人中心按当前学年的科目任课显示班级。</NText>
    </p>
  </NModal>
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
  min-height: 0;
}

.class-card {
  height: 100%;
}

@media (max-width: 600px) {
  .class-card {
    height: auto;
  }
  .class-menu {
    max-height: 240px;
    overflow-y: auto;
  }
}
</style>
