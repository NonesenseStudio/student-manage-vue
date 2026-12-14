<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import {
  NButton,
  NCard,
  NSelect,
  NSpace,
  NTable,
  NText,
  useMessage,
} from "naive-ui";
import YearPicker from "./SchoolYearPicker.vue";
import { apiClient } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

type Subject = { id: number; name: string; enabled: number };
type SchoolClass = { id: number; name: string; archivedYear: number | null };
type Teacher = { id: string; name: string; username: string };
type Assignment = {
  id: number;
  academicYear: number;
  term: number;
  classId: number;
  subjectId: number;
  teacherId: string;
};
type Entry = {
  id: number;
  assignmentId: number;
  weekday: number;
  period: number;
};

const props = defineProps<{ section: "assignment" | "timetable" }>();
type Data = {
  subjects: Subject[];
  classes: SchoolClass[];
  teachers: Teacher[];
  assignments: Assignment[];
  entries: Entry[];
  academicYear: number;
};
const data = shallowRef<Data | null>(null);
const auth = useAuthStore();
const canEdit = computed(
  () =>
    auth.user?.role === "admin" &&
    auth.hasPermission(`school:${props.section}:edit`) &&
    data.value?.classes.find((c) => c.id === classId.value)?.archivedYear ===
      null,
);
const message = useMessage();
const year = ref<number | null>(null),
  term = ref(1),
  classId = ref<number | null>(null);

const subjectId = ref<number | null>(null),
  teacherId = ref<string | null>(null);
const cellVersion = ref(0);

const busy = ref(false),
  loading = ref(false),
  failed = ref(false);
const options = <T extends string | number>(items: { id: T; name: string }[]) =>
  items.map((item) => ({ label: item.name, value: item.id }));
const classes = computed(() =>
  (data.value?.classes ?? []).map((c) => ({
    label: c.name + (c.archivedYear === null ? "" : "（已归档）"),
    value: c.id,
  })),
);
const subjects = computed(() =>
  options((data.value?.subjects ?? []).filter((s) => s.enabled)),
);
const teachers = computed(() =>
  (data.value?.teachers ?? []).map((t) => ({
    label: `${t.name}（${t.username}）`,
    value: t.id,
  })),
);
const filteredAssignments = computed(() =>
  (data.value?.assignments ?? []).filter(
    (a) =>
      a.academicYear === year.value &&
      a.term === term.value &&
      a.classId === classId.value,
  ),
);
const assignmentOptions = computed(() =>
  filteredAssignments.value.map((a) => ({
    value: a.id,
    label: `${subjectLabel(a.subjectId)} · ${teacherLabel(a.teacherId)}`,
  })),
);

function subjectLabel(id: number) {
  return data.value?.subjects.find((s) => s.id === id)?.name ?? "未知科目";
}
function teacherLabel(id: string) {
  return data.value?.teachers.find((t) => t.id === id)?.name ?? "已停用教师";
}
function cell(day: number, p: number) {
  return (data.value?.entries ?? []).find(
    (e) =>
      e.weekday === day &&
      e.period === p &&
      filteredAssignments.value.some((a) => a.id === e.assignmentId),
  );
}
function entryLabel(entry: Entry) {
  const a = filteredAssignments.value.find(
    (item) => item.id === entry.assignmentId,
  );
  return a ? `${subjectLabel(a.subjectId)} · ${teacherLabel(a.teacherId)}` : "";
}

let request = 0;
async function load() {
  const seq = ++request;
  loading.value = true;
  failed.value = false;
  try {
    const result = await apiClient.get<Data>("/teaching/" + props.section, {
      params: { year: year.value, term: term.value, classId: classId.value },
    });
    if (seq !== request) return;
    data.value = result.data;
    year.value ??= result.data.academicYear;
  } catch {
    if (seq === request) failed.value = true;
  } finally {
    if (seq === request) loading.value = false;
  }
}
watch([year, term, classId], ([y]) => {
  if (y !== null && data.value) void load();
});
onMounted(load);
async function save(action: string, input: Record<string, unknown>) {
  if (busy.value) return false;
  busy.value = true;
  try {
    await apiClient.post(`/teaching/${action}`, input);
    await load();
    message.success("保存成功");
    return true;
  } catch {
    return false;
  } finally {
    busy.value = false;
  }
}

async function saveCell(
  day: number,
  period: number,
  assignmentId: number | null,
) {
  const entry = cell(day, period);
  if (assignmentId === (entry?.assignmentId ?? null)) return;
  if (assignmentId === null) {
    if (entry) await save("delete-entry", { id: entry.id });
  } else if (entry) {
    await save("update-entry", { id: entry.id, assignmentId });
  } else {
    await save("entry", { assignmentId, weekday: day, period });
  }
  cellVersion.value++;
}
</script>
<template>
  <div class="teaching">
    <NSpace align="center" wrap>
      <NText>学年</NText><YearPicker v-model="year" :disabled="busy" />
      <NSelect
        :disabled="busy"
        v-model:value="term"
        class="short"
        :options="[
          { label: '上学期', value: 1 },
          { label: '下学期', value: 2 },
        ]"
      />
      <NSelect
        :disabled="busy"
        v-model:value="classId"
        class="wide"
        :options="classes"
        placeholder="选择班级"
        filterable
      />
    </NSpace>

    <NButton v-if="failed" @click="load">重新加载</NButton>
    <NText v-else-if="loading">正在加载…</NText>
    <NText v-else-if="!classId || !year">请选择学年和班级</NText>
    <NCard
      v-else-if="section === 'assignment'"
      title="班级任课配置"
      size="small"
    >
      <NSpace v-if="canEdit" align="center"
        ><NSelect
          v-model:value="subjectId"
          class="wide"
          :options="subjects"
          placeholder="科目"
        /><NSelect
          v-model:value="teacherId"
          class="wide"
          :options="teachers"
          placeholder="教师"
          filterable
        /><NButton
          type="primary"
          :disabled="!subjectId || !teacherId"
          :loading="busy"
          @click="
            save('assignment', {
              academicYear: year,
              term,
              classId,
              subjectId,
              teacherId,
            })
          "
          >添加任课</NButton
        ></NSpace
      >
      <p v-if="!filteredAssignments.length">该班本学期尚未配置任课</p>
      <NTable v-else size="small"
        ><thead>
          <tr>
            <th>科目</th>
            <th>教师</th>
            <th v-if="canEdit">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in filteredAssignments" :key="a.id">
            <td>{{ subjectLabel(a.subjectId) }}</td>
            <td>{{ teacherLabel(a.teacherId) }}</td>
            <td v-if="canEdit">
              <NButton
                text
                type="error"
                @click="save('delete-assignment', { id: a.id })"
                >删除</NButton
              >
            </td>
          </tr>
        </tbody></NTable
      ><NText depth="3">删除已有课表的任课配置前，请先移除课表条目。</NText>
    </NCard>

    <NCard v-else title="班级周课表" size="small"
      ><NText>{{
        filteredAssignments.length
          ? "每周一至周五，每天 8 节。"
          : "该班本学期尚未配置任课。"
      }}</NText>
      <div class="table-scroll">
        <NTable bordered size="small"
          ><thead>
            <tr>
              <th>节次</th>
              <th
                v-for="day in ['周一', '周二', '周三', '周四', '周五']"
                :key="day"
              >
                {{ day }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in 8" :key="p">
              <td>第 {{ p }} 节</td>
              <td v-for="day in 5" :key="day">
                <NSelect
                  v-if="canEdit"
                  :key="cellVersion"
                  :value="cell(day, p)?.assignmentId ?? null"
                  :options="assignmentOptions"
                  :disabled="
                    busy || !assignmentOptions.length || !classId || !year
                  "
                  :aria-label="`周${['一', '二', '三', '四', '五'][day - 1]}第 ${p} 节任课`"
                  placeholder="选择任课"
                  clearable
                  filterable
                  @update:value="(value) => saveCell(day, p, value)"
                />
                <template v-else-if="cell(day, p)">{{
                  entryLabel(cell(day, p)!)
                }}</template>
              </td>
            </tr>
          </tbody></NTable
        >
      </div>
    </NCard>
  </div>
</template>
<style scoped>
.teaching {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}
.n-card {
  margin-bottom: 16px;
}
.n-card :deep(.n-space) {
  margin: 12px 0;
}
.short {
  width: 120px;
}
.wide {
  width: 200px;
}
.table-scroll {
  overflow-x: auto;
}
.table-scroll table {
  min-width: 1000px;
}
</style>
