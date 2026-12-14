<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import {
  NCard,
  NTable,
  NButton,
  NSelect,
  NSpace,
  NCheckbox,
  useMessage,
} from "naive-ui";
import YearPicker from "@/components/SchoolYearPicker.vue";
import { useAuthStore } from "@/stores/auth";
import { apiClient } from "@/api/client";
import { useExams, options, terms, states } from "@/api/exams";
const { year, term, data, loading, failed, load, examId, selected, subjects } =
  useExams("score");
type Score = {
  id: string;
  username: string;
  name: string;
  version: number;
  score: number | null;
};
type Row = Score & { input: string; absent: boolean };
const auth = useAuthStore(),
  msg = useMessage();
const subjectId = ref<number | null>(null),
  classId = ref<number | null>(null),
  rows = ref<Row[]>([]);
const busy = ref(false),
  rowError = ref(false);
const subject = computed(() =>
  subjects.value.find((s) => s.id === subjectId.value),
);
const classes = computed(() =>
  data.value?.classes.filter((c) => c.subjectId === subjectId.value),
);
const edit = computed(
  () =>
    selected.value?.state === "open" &&
    auth.user?.role === "admin" &&
    auth.hasPermission("school:score:edit"),
);
function changed(r: Row) {
  return (
    r.input !== String(r.score ?? "") ||
    r.absent !== (r.version > 0 && r.score === null)
  );
}
const pending = computed(() => rows.value.filter(changed));
function valid(r: Row) {
  return (
    r.absent ||
    (/^\d+(\.\d+)?$/.test(r.input) &&
      Number(r.input) <= (subject.value?.maxScore ?? 0))
  );
}
const done = computed(() => rows.value.filter(valid).length);
function discard() {
  return (
    !busy.value &&
    (!pending.value.length ||
      window.confirm("还有未保存的成绩，确认放弃修改？"))
  );
}
onBeforeRouteLeave(() => discard());
function warn(e: BeforeUnloadEvent) {
  if (pending.value.length) {
    e.preventDefault();
    e.returnValue = true;
  }
}
onMounted(() => window.addEventListener("beforeunload", warn));
onUnmounted(() => window.removeEventListener("beforeunload", warn));
function reset(r: Score): Row {
  return {
    ...r,
    input: String(r.score ?? ""),
    absent: r.version > 0 && r.score === null,
  };
}
async function select(
  key: "year" | "term" | "exam" | "subject" | "class",
  value: number | null,
) {
  if (!discard()) return;
  rows.value = [];
  rowError.value = false;
  classId.value = null;
  if (key !== "class") subjectId.value = null;
  if (key === "year" || key === "term") {
    examId.value = null;
    if (key === "year") year.value = value;
    else term.value = value ?? 1;
    await load();
  } else if (key === "exam") examId.value = value;
  else if (key === "subject") subjectId.value = value;
  else if (value) {
    classId.value = value;
    busy.value = true;
    try {
      const result = await apiClient.get<{ items: Score[] }>("/exams/scores", {
        params: { examSubjectId: subjectId.value, classId: value },
      });
      rows.value = result.data.items.map(reset);
    } catch {
      rowError.value = true;
    } finally {
      busy.value = false;
    }
  }
}
async function save() {
  if (!edit.value || busy.value || !pending.value.length) return;
  const batch = pending.value;
  if (batch.some((r) => !valid(r))) {
    msg.warning("请填写有效成绩，缺考学生请勾选缺考。");
    return;
  }
  busy.value = true;
  try {
    await apiClient.put("/exams/scores", {
      examSubjectId: subjectId.value,
      classId: classId.value,
      rows: batch.map((r) => ({
        id: r.id,
        score: r.absent ? null : Number(r.input),
        absent: r.absent,
        version: r.version,
      })),
    });
    for (const r of batch) {
      r.score = r.absent ? null : Number(r.input);
      r.version++;
      r.input = String(r.score ?? "");
    }
    msg.success("已保存 " + batch.length + " 条成绩。");
  } catch {
    /* Keep edits on errors. */
  } finally {
    busy.value = false;
  }
}
function paste(e: ClipboardEvent, i: number) {
  const text = e.clipboardData?.getData("text/plain").trimEnd();
  if (!text || !/[\n\t]/.test(text)) return;
  e.preventDefault();
  const lines = text.split(/\r?\n/).map((s) => s.trim());
  if (
    i + lines.length > rows.value.length ||
    lines.some(
      (s) =>
        s !== "缺考" &&
        (!/^\d+(\.\d+)?$/.test(s) ||
          Number(s) > (subject.value?.maxScore ?? 0)),
    )
  ) {
    msg.warning("请粘贴一列有效成绩或“缺考”，行数不能超过剩余学生数。");
    return;
  }
  lines.forEach((s, n) => {
    const row = rows.value[i + n]!;
    row.absent = s === "缺考";
    row.input = row.absent ? "" : s;
  });
}
function next(e: KeyboardEvent) {
  const el = e.target as HTMLInputElement;
  const inputs = Array.from(
    el
      .closest("table")!
      .querySelectorAll<HTMLInputElement>("input.mark:enabled"),
  );
  inputs[inputs.indexOf(el) + 1]?.select();
}
</script>
<template>
  <NCard title="成绩录入">
    <NSpace align="center">
      学年<YearPicker
        :model-value="year"
        :disabled="busy || loading"
        @update:model-value="select('year', $event)"
      />
      <NSelect
        style="width: 120px"
        :value="term"
        :disabled="busy || loading"
        :options="terms"
        @update:value="select('term', $event)"
      />
      <NSelect
        style="width: 190px"
        placeholder="选择考试"
        :value="examId"
        :disabled="busy || loading"
        :options="options(data?.exams.filter((e) => e.state !== 'draft'))"
        @update:value="select('exam', $event)"
      />
      <NSelect
        style="width: 160px"
        placeholder="选择科目"
        :disabled="busy || !examId"
        :value="subjectId"
        :options="options(subjects)"
        @update:value="select('subject', $event)"
      />
      <NSelect
        style="width: 170px"
        filterable
        placeholder="选择班级"
        :disabled="busy || !subjectId"
        :value="classId"
        :options="options(classes)"
        @update:value="select('class', $event)"
      />
    </NSpace>
    <p v-if="failed"><NButton @click="load">重新加载考试</NButton></p>
    <p v-else-if="loading">正在加载考试…</p>
    <p v-else-if="!data?.exams.some((e) => e.state !== 'draft')">
      本学期暂无已开始的考试
    </p>
    <p v-else-if="!classId">请选择考试、科目和参考班级。</p>
    <p v-else-if="rowError">
      <NButton @click="select('class', classId)">重新加载名单</NButton>
    </p>
    <template v-else-if="selected && subject">
      <NSpace align="center" style="margin: 16px 0">
        {{ states[selected.state] }} · 满分 {{ subject.maxScore }} · 已填写
        {{ done }} / {{ rows.length }} · 待保存 {{ pending.length }}
        <template v-if="edit">
          <NButton
            :disabled="busy || !pending.length"
            @click="discard() && (rows = rows.map(reset))"
            >放弃修改</NButton
          >
          <NButton
            type="primary"
            :loading="busy"
            :disabled="!pending.length"
            @click="save"
            >保存成绩</NButton
          >
        </template>
        <NButton :disabled="busy" @click="select('class', classId)"
          >重新加载</NButton
        >
      </NSpace>
      <div style="overflow: auto; max-height: 60vh">
        <NTable size="small"
          ><thead>
            <tr>
              <th>学号</th>
              <th>姓名</th>
              <th>成绩</th>
              <th v-if="edit">缺考</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in rows" :key="r.id">
              <td>{{ r.username }}</td>
              <td>{{ r.name }}</td>
              <td>
                <input
                  v-if="edit"
                  class="mark"
                  :aria-label="r.name + '成绩'"
                  :aria-invalid="changed(r) && !valid(r)"
                  :disabled="r.absent || busy"
                  v-model.trim="r.input"
                  inputmode="decimal"
                  @paste="paste($event, i)"
                  @keydown.enter.prevent="next"
                /><template v-else>{{
                  r.absent ? "缺考" : (r.score ?? "—")
                }}</template>
              </td>
              <td v-if="edit">
                <NCheckbox
                  :disabled="busy"
                  v-model:checked="r.absent"
                  :aria-label="r.name + '缺考'"
                />
              </td>
              <td>
                {{
                  changed(r)
                    ? valid(r)
                      ? "待保存"
                      : "请检查分数"
                    : r.absent
                      ? "缺考"
                      : r.version
                        ? "已录入"
                        : "未录入"
                }}
              </td>
            </tr>
          </tbody></NTable
        >
      </div>
    </template>
  </NCard>
</template>
<style scoped>
.mark {
  color: inherit;
  background: transparent;
  border: 1px solid #8888;
  border-radius: 4px;
  padding: 7px;
  width: 100px;
  font: inherit;
}
.mark[aria-invalid="true"] {
  border-color: #d03050;
}
th {
  position: sticky;
  top: 0;
  z-index: 1;
}
</style>
