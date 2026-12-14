<script setup lang="ts">
import { ref, computed, watch } from "vue";
import {
  NCard,
  NSpace,
  NInput,
  NInputNumber,
  NSelect,
  NTable,
  NButton,
  NPopconfirm,
  useMessage,
} from "naive-ui";
import YearPicker from "@/components/SchoolYearPicker.vue";
import { useAuthStore } from "@/stores/auth";
import { apiClient } from "@/api/client";
import { useExams, options, terms, states } from "@/api/exams";
const { year, term, data, loading, failed, load, examId, selected, subjects } =
  useExams("exam");
const auth = useAuthStore(),
  msg = useMessage();
const edit = computed(
  () => auth.user?.role === "admin" && auth.hasPermission("school:exam:edit"),
);
const name = ref(""),
  subjectId = ref<number | null>(null),
  maxScore = ref<number | null>(100),
  classIds = ref<number[]>([]),
  busy = ref(false);
watch(examId, () => {
  subjectId.value = null;
  classIds.value = [];
});
async function filter(y: number | null, t: number) {
  year.value = y;
  term.value = t;
  examId.value = null;
  await load();
}
async function save(action: string) {
  if (busy.value) return;
  busy.value = true;
  try {
    await apiClient.post("/exams/exam", {
      action,
      examId: examId.value,
      year: year.value,
      term: term.value,
      name: name.value,
      subjectId: subjectId.value,
      maxScore: maxScore.value,
      classIds: classIds.value,
    });
    if (action === "create") name.value = "";
    subjectId.value = null;
    msg.success("考试信息已保存。");
    await load();
  } catch {
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <NCard title="考试安排">
    <NSpace align="center">
      学年
      <YearPicker
        :model-value="year"
        :disabled="busy || loading"
        @update:model-value="filter($event, term)"
      />
      <NSelect
        style="width: 120px"
        :value="term"
        :disabled="busy || loading"
        :options="terms"
        @update:value="filter(year, $event)"
      />
      <template v-if="edit"
        ><NInput
          v-model:value="name"
          placeholder="考试名称"
          maxlength="100"
        /><NButton
          type="primary"
          :disabled="!name.trim() || loading || failed"
          :loading="busy"
          @click="save('create')"
          >创建考试</NButton
        ></template
      >
    </NSpace>
    <p v-if="failed"><NButton @click="load">重新加载考试</NButton></p>
    <p v-else-if="loading">正在加载…</p>
    <p v-else-if="!data?.exams.length">本学期暂无考试</p>
    <div v-else style="overflow: auto; margin-top: 16px">
      <NTable
        ><thead>
          <tr>
            <th>考试名称</th>
            <th>状态</th>
            <th>已录入人次</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in data.exams" :key="e.id">
            <td>{{ e.name }}</td>
            <td>{{ states[e.state] }}</td>
            <td>{{ e.total ? e.done + " / " + e.total : "—" }}</td>
            <td>
              <NButton
                text
                type="primary"
                :disabled="busy"
                @click="examId = e.id"
                >{{
                  e.state === "draft" && edit ? "设置考试" : "查看考试"
                }}</NButton
              >
            </td>
          </tr>
        </tbody></NTable
      >
    </div>
  </NCard>
  <NCard
    v-if="selected"
    :title="selected.name + ' · ' + states[selected.state]"
    style="margin-top: 16px"
  >
    <p>
      {{
        subjects
          .map((s) => s.name + "（满分 " + s.maxScore + "）")
          .join("、") || "尚未添加科目"
      }}
    </p>
    <template v-if="edit">
      <template v-if="selected.state === 'draft'">
        <NSpace align="center"
          ><NSelect
            style="width: 180px"
            v-model:value="subjectId"
            :options="options(data?.options)"
            placeholder="选择科目"
          />满分<NInputNumber
            v-model:value="maxScore"
            :min="1"
            :max="1000"
          /><NButton
            :disabled="!subjectId || !maxScore || busy"
            @click="save('subject')"
            >添加科目</NButton
          ></NSpace
        >
        <NSelect
          style="margin: 16px 0"
          multiple
          filterable
          v-model:value="classIds"
          :options="options(data?.classes)"
          placeholder="选择参考班级"
        />
        <NPopconfirm @positive-click="save('start')"
          ><template #trigger
            ><NButton
              type="primary"
              :disabled="busy || !subjects.length || !classIds.length"
              >开始录入</NButton
            ></template
          >确认按当前班级生成参考名单？开始后科目和名单将锁定。</NPopconfirm
        >
      </template>
      <NButton
        v-if="selected.state === 'open'"
        :disabled="busy || !selected.total || selected.done !== selected.total"
        @click="save('review')"
        >完成录入</NButton
      >
      <NSpace v-if="selected.state === 'review'"
        ><NButton :disabled="busy" @click="save('reopen')">继续录入</NButton
        ><NPopconfirm @positive-click="save('publish')"
          ><template #trigger
            ><NButton type="primary" :disabled="busy"
              >发布成绩</NButton
            ></template
          >发布后学生可查看本人成绩，成绩将锁定。确认发布？</NPopconfirm
        ></NSpace
      >
      <NPopconfirm
        v-if="selected.state === 'published'"
        @positive-click="save('archive')"
        ><template #trigger
          ><NButton :disabled="busy">归档考试</NButton></template
        >归档后仍可查询已发布成绩。确认归档？</NPopconfirm
      >
    </template></NCard
  >
</template>
