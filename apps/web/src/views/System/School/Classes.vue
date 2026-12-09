<script setup lang="ts">
import { ref, shallowRef, computed } from "vue";
import { NButton, NFormItem, NModal, NText, useMessage } from "naive-ui";
import CrudListPage from "@/components/CrudListPage/index.vue";
import YearPicker from "@/components/SchoolYearPicker.vue";
import type {
  ColumnConfig,
  CrudApi,
  CrudRecord,
  FormItemConfig,
} from "@/components/CrudListPage/types";
import { useAuthStore } from "@/stores/auth";
import {
  archiveClass,
  createClass,
  getClasses,
  getTeacherOptions,
  updateClass,
  updateSchoolYear,
  type SchoolClass,
} from "@/api/people";

const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const auth = useAuthStore();
const message = useMessage();
const academicYear = ref<number | null>(null);
const yearOpen = ref(false);
const yearInput = ref<number | null>(null);
const pendingArchive = shallowRef<SchoolClass | null>(null);
const submitting = ref(false);
const options = shallowRef<
  { label: string; value: string; disabled: boolean }[]
>([]);

const form = computed<FormItemConfig[]>(() => [
  {
    field: "entryYear",
    label: "入学年份",
    type: "custom",
    component: YearPicker,
    required: true,
  },
  {
    field: "classNumber",
    label: "班号",
    type: "number",
    required: true,
    props: { min: 1, max: 999, precision: 0 },
  },
  {
    field: "headTeacherId",
    label: "班主任",
    type: "select",
    options: options.value,
    props: { filterable: true },
  },
]);

async function openForm(row?: CrudRecord) {
  try {
    const teachers = await getTeacherOptions();
    options.value = teachers.map((teacher) => ({
      label: teacher.name + "（" + teacher.username + "）",
      value: teacher.id,
      disabled: teacher.classId !== null && teacher.classId !== row?.id,
    }));
    if (row) await page.value?.openEditDialog(row);
    else page.value?.openAddDialog({ entryYear: academicYear.value });
  } catch {
    // The API client displays the request error.
  }
}

const columns: ColumnConfig[] = [
  { prop: "name", label: "班级", minWidth: 160 },
  { prop: "entryYear", label: "入学年份", width: 110 },
  {
    prop: "headTeacherName",
    label: "班主任",
    minWidth: 130,
    formatter: (row, _column, name) => (row.group ? "" : (name ?? "未指定")),
  },
  {
    prop: "archivedYear",
    label: "归档学年",
    width: 110,
    formatter: (_row, _column, year) => (year ? year + "–" + (year + 1) : ""),
  },
  {
    type: "action",
    label: "操作",
    width: 170,
    align: "center",
    actions: [
      {
        label: "编辑",
        type: "primary",
        show: (row) =>
          !row.group &&
          row.archivedYear === null &&
          auth.hasPermission("system:class:edit"),
        onClick: (row) => void openForm(row),
      },
      {
        label: "毕业归档",
        type: "warning",
        show: (row) =>
          !row.group &&
          row.grade === "待归档" &&
          auth.hasPermission("system:class:archive"),
        onClick: (row) => {
          pendingArchive.value = row as SchoolClass;
        },
      },
    ],
  },
];

function formInput(data: CrudRecord) {
  return {
    entryYear: data.entryYear,
    classNumber: data.classNumber,
    headTeacherId: data.headTeacherId ?? null,
  };
}

const api: CrudApi = {
  async list() {
    const result = await getClasses();
    academicYear.value = result.academicYear;
    const groups = new Map<string, SchoolClass[]>();
    for (const item of result.items) {
      if (!groups.has(item.grade)) groups.set(item.grade, []);
      groups.get(item.grade)!.push(item);
    }
    return {
      data: [...groups].map(([grade, children]) => ({
        id: "grade:" + grade,
        name: grade,
        group: true,
        children,
      })),
    };
  },
  create: (data) => createClass(formInput(data)),
  update: (id, data) => updateClass(id, formInput(data)),
};

function openYear() {
  yearInput.value = academicYear.value;
  yearOpen.value = true;
}

async function saveYear() {
  if (yearInput.value === null || submitting.value) return false;
  submitting.value = true;
  try {
    await updateSchoolYear(yearInput.value);
    yearOpen.value = false;
    message.success("当前学年已更新。");
    await page.value?.refresh();
  } catch {
    return false;
  } finally {
    submitting.value = false;
  }
  return false;
}

async function confirmArchive() {
  if (!pendingArchive.value || submitting.value) return false;
  submitting.value = true;
  try {
    await archiveClass(pendingArchive.value.id);
    pendingArchive.value = null;
    message.success("班级已归档。");
    await page.value?.refresh();
  } catch {
    return false;
  } finally {
    submitting.value = false;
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
    :pagination="false"
    :show-add="false"
    auto-expand-tree
    add-title="新增班级"
    edit-title="编辑班级"
  >
    <template #toolbar-left>
      <NButton
        v-if="auth.hasPermission('system:class:add')"
        type="primary"
        @click="openForm()"
        >新增班级</NButton
      >
    </template>
    <template #toolbar-right>
      <NText v-if="academicYear !== null"
        >当前学年 {{ academicYear }}–{{ academicYear + 1 }}</NText
      >
      <NButton
        v-if="auth.hasPermission('system:class:schoolYear')"
        @click="openYear"
        >切换学年</NButton
      >
    </template>
  </CrudListPage>
  <NModal
    :show="yearOpen"
    preset="dialog"
    title="切换学年"
    positive-text="保存"
    negative-text="取消"
    :loading="submitting"
    :closable="!submitting"
    :mask-closable="false"
    @positive-click="saveYear"
    @negative-click="yearOpen = false"
    @close="yearOpen = false"
  >
    <NFormItem label="学年起始年份">
      <YearPicker v-model="yearInput" />
    </NFormItem>
    <p>保存后，各班级按入学年份显示对应年级。</p>
  </NModal>
  <NModal
    :show="!!pendingArchive"
    preset="dialog"
    title="毕业归档"
    positive-text="归档"
    negative-text="取消"
    :content="
      '确认归档' +
      (pendingArchive?.name ?? '') +
      '？归档后将保留学生记录，并结束当前班主任指派。'
    "
    :loading="submitting"
    :closable="!submitting"
    :mask-closable="false"
    @positive-click="confirmArchive"
    @negative-click="pendingArchive = null"
    @close="pendingArchive = null"
  />
</template>
