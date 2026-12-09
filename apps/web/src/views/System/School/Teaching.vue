<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from "vue";
import {
  NButton,
  NCard,
  NInput,
  NInputNumber,
  NSelect,
  NSpace,
  NTabPane,
  NTabs,
  NTable,
  NText,
  useMessage,
} from "naive-ui";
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
type Exam = { id: number; name: string; academicYear: number; term: number };
type ExamSubject = {
  id: number;
  examId: number;
  subjectId: number;
  maxScore: number;
};
type Data = {
  subjects: Subject[];
  classes: SchoolClass[];
  teachers: Teacher[];
  assignments: Assignment[];
  entries: Entry[];
  exams: Exam[];
  examSubjects: ExamSubject[];
  academicYear: number;
};
type StudentScore = {
  id: string;
  name: string;
  username: string;
  score: number | null;
  scoreClassId: number | null;
};
const data = shallowRef<Data | null>(null);
const auth = useAuthStore();
const canEdit = computed(
  () =>
    auth.user?.role === "admin" && auth.hasPermission("school:teaching:edit"),
);
const message = useMessage();
const year = ref<number | null>(null),
  term = ref(1),
  classId = ref<number | null>(null);
const subjectName = ref(""),
  editingSubject = ref<number | null>(null),
  subjectEnabled = ref(1);
const subjectId = ref<number | null>(null),
  teacherId = ref<string | null>(null);
const weekday = ref(1),
  period = ref(1),
  assignmentId = ref<number | null>(null);
const examName = ref(""),
  examId = ref<number | null>(null),
  examSubjectId = ref<number | null>(null),
  maxScore = ref<number | null>(100);
const scores = ref<StudentScore[]>([]),
  busy = ref(false),
  scoreLoading = ref(false);
const options = <T extends string | number>(items: { id: T; name: string }[]) =>
  items.map((item) => ({ label: item.name, value: item.id }));
const classes = computed(() => options(data.value?.classes ?? []));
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
const filteredExams = computed(() =>
  (data.value?.exams ?? []).filter(
    (e) => e.academicYear === year.value && e.term === term.value,
  ),
);
const examOptions = computed(() => options(filteredExams.value));
const examSubjectOptions = computed(() =>
  (data.value?.examSubjects ?? [])
    .filter((s) => s.examId === examId.value)
    .map((s) => ({
      value: s.id,
      label: `${subjectLabel(s.subjectId)}（满分 ${s.maxScore}）`,
    })),
);
const selectedMax = computed(
  () =>
    data.value?.examSubjects.find((s) => s.id === examSubjectId.value)
      ?.maxScore ?? 100,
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
async function load() {
  const result = await apiClient.get<Data>("/teaching");
  data.value = result.data;
  year.value ??= result.data.academicYear;
}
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
async function saveSubject() {
  if (
    await save(editingSubject.value ? "subject-update" : "subject", {
      id: editingSubject.value,
      name: subjectName.value,
      enabled: subjectEnabled.value,
    })
  ) {
    subjectName.value = "";
    editingSubject.value = null;
    subjectEnabled.value = 1;
  }
}
async function loadScores() {
  scores.value = [];
  if (!examSubjectId.value || !classId.value) return;
  const selectedExamSubject = examSubjectId.value,
    selectedClass = classId.value;
  scoreLoading.value = true;
  try {
    const result = await apiClient.get<{ items: StudentScore[] }>(
      "/teaching/scores",
      {
        params: { examSubjectId: selectedExamSubject, classId: selectedClass },
      },
    );
    if (
      selectedExamSubject === examSubjectId.value &&
      selectedClass === classId.value
    )
      scores.value = result.data.items;
  } catch {
    /* API client displays the error. */
  } finally {
    scoreLoading.value = false;
  }
}
watch([examSubjectId, classId], () => void loadScores());
watch([year, term], () => {
  assignmentId.value = null;
  examId.value = null;
  examSubjectId.value = null;
});
watch(examId, () => {
  examSubjectId.value = null;
});
onMounted(() => {
  void load().catch(() => {});
});
</script>

<template>
  <div class="teaching">
    <NSpace align="center" wrap>
      <NText>学年起始年份</NText
      ><NInputNumber
        v-model:value="year"
        :min="1900"
        :max="9998"
        :precision="0"
      />
      <NSelect
        v-model:value="term"
        class="short"
        :options="[
          { label: '上学期', value: 1 },
          { label: '下学期', value: 2 },
        ]"
      />
      <NSelect
        v-model:value="classId"
        class="wide"
        :options="classes"
        placeholder="选择班级"
        filterable
      />
    </NSpace>
    <NTabs type="line" animated>
      <NTabPane name="subject" tab="科目与任课">
        <NCard title="科目" size="small">
          <div v-if="canEdit" class="subject-form">
            <NInput
              v-model:value="subjectName"
              maxlength="100"
              placeholder="科目名称"
            /><NSelect
              v-if="editingSubject"
              v-model:value="subjectEnabled"
              class="short"
              :options="[
                { label: '启用', value: 1 },
                { label: '停用', value: 0 },
              ]"
            /><NButton type="primary" :loading="busy" @click="saveSubject">{{
              editingSubject ? "保存科目" : "新增科目"
            }}</NButton
            ><NButton
              v-if="editingSubject"
              @click="
                editingSubject = null;
                subjectName = '';
                subjectEnabled = 1;
              "
              >取消</NButton
            >
          </div>
          <NTable size="small"
            ><thead>
              <tr>
                <th>科目</th>
                <th>状态</th>
                <th v-if="canEdit">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in data?.subjects" :key="s.id">
                <td>{{ s.name }}</td>
                <td>{{ s.enabled ? "启用" : "停用" }}</td>
                <td v-if="canEdit">
                  <NButton
                    text
                    @click="
                      editingSubject = s.id;
                      subjectName = s.name;
                      subjectEnabled = s.enabled;
                    "
                    >编辑</NButton
                  >
                </td>
              </tr>
            </tbody></NTable
          >
        </NCard>
        <NCard title="班级任课配置" size="small">
          <NText>请先选择上方学年、学期和班级。</NText>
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
          <NTable size="small"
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
      </NTabPane>
      <NTabPane name="timetable" tab="课程表">
        <NCard title="班级周课表" size="small"
          ><NText
            >每周一至周五，每天最多 8 节。请选择上方学年、学期和班级。</NText
          >
          <NSpace v-if="canEdit" align="center"
            ><NSelect
              v-model:value="assignmentId"
              class="wide"
              :options="assignmentOptions"
              placeholder="选择任课"
            /><NSelect
              v-model:value="weekday"
              class="short"
              :options="
                [1, 2, 3, 4, 5].map((v) => ({
                  label: '周' + ['一', '二', '三', '四', '五'][v - 1],
                  value: v,
                }))
              "
            /><NInputNumber
              v-model:value="period"
              :min="1"
              :max="8"
              :precision="0"
            /><NButton
              type="primary"
              :loading="busy"
              @click="save('entry', { assignmentId, weekday, period })"
              >添加课程</NButton
            ></NSpace
          >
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
                    <template v-if="cell(day, p)"
                      >{{ entryLabel(cell(day, p)!) }}
                      <NButton
                        v-if="canEdit"
                        text
                        type="error"
                        @click="save('delete-entry', { id: cell(day, p)!.id })"
                        >移除</NButton
                      ></template
                    >
                  </td>
                </tr>
              </tbody></NTable
            >
          </div>
        </NCard>
      </NTabPane>
      <NTabPane name="scores" tab="考试与成绩">
        <NCard title="考试设置" size="small"
          ><NSpace v-if="canEdit"
            ><NInput
              v-model:value="examName"
              placeholder="考试名称"
              maxlength="100"
            /><NButton
              type="primary"
              :loading="busy"
              @click="
                save('exam', { name: examName, academicYear: year, term })
              "
              >新增考试</NButton
            ></NSpace
          >
          <NSpace align="center"
            ><NSelect
              v-model:value="examId"
              class="wide"
              :options="examOptions"
              placeholder="选择考试"
            /><NSelect
              v-if="canEdit"
              v-model:value="subjectId"
              class="wide"
              :options="subjects"
              placeholder="考试科目"
            /><NInputNumber
              v-if="canEdit"
              v-model:value="maxScore"
              :min="1"
              :max="1000"
              placeholder="满分"
            /><NButton
              v-if="canEdit"
              :loading="busy"
              @click="save('exam-subject', { examId, subjectId, maxScore })"
              >添加科目</NButton
            ></NSpace
          >
        </NCard>
        <NCard title="成绩录入" size="small"
          ><NSpace align="center"
            ><NSelect
              v-model:value="examSubjectId"
              class="wide"
              :options="examSubjectOptions"
              placeholder="选择考试科目"
            /><NText>请选择上方班级；空白表示未录入。</NText
            ><NButton :loading="scoreLoading" @click="loadScores"
              >刷新</NButton
            ></NSpace
          >
          <NTable size="small"
            ><thead>
              <tr>
                <th>学号</th>
                <th>姓名</th>
                <th>成绩（满分 {{ selectedMax }}）</th>
                <th v-if="canEdit">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in scores" :key="s.id">
                <td>{{ s.username }}</td>
                <td>{{ s.name }}</td>
                <td>
                  <NInputNumber
                    v-model:value="s.score"
                    :min="0"
                    :max="selectedMax"
                    :disabled="!canEdit"
                    clearable
                  />
                </td>
                <td v-if="canEdit">
                  <NButton
                    :disabled="s.score === null"
                    :loading="busy"
                    @click="
                      save('score', {
                        examSubjectId,
                        classId,
                        studentId: s.id,
                        score: s.score,
                      }).then(loadScores)
                    "
                    >保存</NButton
                  >
                </td>
              </tr>
            </tbody></NTable
          >
        </NCard>
      </NTabPane>
    </NTabs>
  </div>
</template>

<style scoped>
.teaching {
  display: grid;
  gap: 16px;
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
.subject-form {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 12px 0;
}
.subject-form :deep(.n-input) {
  width: 200px;
}
.wide {
  width: 200px;
}
.table-scroll {
  overflow-x: auto;
}
.table-scroll table {
  min-width: 720px;
}
</style>
