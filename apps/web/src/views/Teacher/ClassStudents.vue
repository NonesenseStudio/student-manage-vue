<script setup lang="ts">
import { ref } from "vue";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  CrudApi,
  FormItemConfig,
} from "@/components/CrudListPage/types";
import { getClassStudents, updateClassStudent } from "@/api/people";
import { useAuthStore } from "@/stores/auth";

const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const auth = useAuthStore();
const form: FormItemConfig[] = [
  {
    field: "name",
    label: "学生姓名",
    required: true,
    props: { maxlength: 100 },
  },
];
const columns: ColumnConfig[] = [
  { prop: "name", label: "学生姓名", minWidth: 150 },
  { prop: "className", label: "班级", minWidth: 150 },
  {
    type: "action",
    label: "操作",
    width: 120,
    actions: [
      {
        label: "修改姓名",
        type: "primary",
        show: () => auth.hasPermission("school:classStudent:edit"),
        onClick: (row) => void page.value?.openEditDialog(row),
      },
    ],
  },
];
const api: CrudApi = {
  list: async () => ({ data: await getClassStudents() }),
  update: (id, data) => updateClassStudent(id, data.name),
};
</script>

<template>
  <CrudListPage
    ref="page"
    :api="api"
    :columns="columns"
    :form-items="form"
    :pagination="false"
    :show-add="false"
    edit-title="修改学生姓名"
  />
</template>
