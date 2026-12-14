<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import {
  NCard,
  NGrid,
  NGridItem,
  NStatistic,
  NSpace,
  NTable,
  NButton,
  NSelect,
} from "naive-ui";
import { RouterLink } from "vue-router";
import { apiClient } from "@/api/client";
import { terms } from "@/api/exams";
import { useAuthStore } from "@/stores/auth";
import { useNavigationStore } from "@/stores/navigation";
const auth = useAuthStore(),
  navigation = useNavigationStore();
const admin = computed(() => auth.user?.role === "admin");
const shortcuts = computed(() =>
  navigation.data.menus.filter(
    (m) =>
      !m.hidden &&
      m.component &&
      [
        "/System/User/Users.vue",
        "/System/School/Classes.vue",
        "/System/School/Assignments.vue",
        "/System/School/Timetable.vue",
        "/System/School/Scores.vue",
        "/Teacher/ClassStudents.vue",
      ].includes(m.component) &&
      m.path,
  ),
);
const overview = shallowRef<{
  students: number;
  teachers: number;
  classes: number;
  academicYear: number;
  vacant: number;
  graduating: number;
}>();
const school = shallowRef<{
  courses: {
    term: number;
    weekday: number;
    period: number;
    className: string;
    subject: string;
    teacher: string;
  }[];
  scores: {
    year: number;
    term: number;
    name: string;
    subject: string;
    score: number | null;
    maxScore: number;
  }[];
}>();
const term = ref(1),
  failed = ref(false);
const courses = computed(() =>
  school.value?.courses.filter((c) => c.term === term.value),
);
async function load() {
  failed.value = false;
  try {
    if (!admin.value)
      school.value = (await apiClient.get("/profile/school")).data;
    else if (auth.hasPermission("school:teaching:list"))
      overview.value = (await apiClient.get("/teaching/overview")).data;
  } catch {
    failed.value = true;
  }
}
onMounted(load);
</script>
<template>
  <div class="home">
    <NSpace v-if="shortcuts.length" align="center"
      ><RouterLink v-for="m in shortcuts" :key="m.path!" :to="m.path!"
        ><NButton>{{ m.title }}</NButton></RouterLink
      ></NSpace
    >
    <NButton v-if="failed" @click="load">重新加载</NButton>
    <template v-if="overview">
      <h2>{{ overview.academicYear }}–{{ overview.academicYear + 1 }} 学年</h2>
      <NGrid cols="1 s:3" responsive="screen" :x-gap="16" :y-gap="16">
        <NGridItem
          ><NCard
            ><NStatistic
              label="在用班级学生（账号已启用）"
              :value="overview.students" /></NCard
        ></NGridItem>
        <NGridItem
          ><NCard
            ><NStatistic
              label="已启用教师账号"
              :value="overview.teachers" /></NCard
        ></NGridItem>
        <NGridItem
          ><NCard
            ><NStatistic label="在用班级" :value="overview.classes" /></NCard
        ></NGridItem>
      </NGrid>
      <NCard v-if="overview.vacant || overview.graduating" title="班级待办">
        <p v-if="overview.vacant">{{ overview.vacant }} 个班级尚未分配班主任</p>
        <p v-if="overview.graduating">
          {{ overview.graduating }} 个毕业班待归档
        </p>
      </NCard></template
    >
    <template v-if="school">
      <NCard title="我的课表"
        ><template #header-extra
          ><NSelect v-model:value="term" :options="terms" style="width: 120px"
        /></template>
        <p v-if="!courses?.length">本学期暂无课程安排</p>
        <div v-else class="scroll">
          <NTable size="small"
            ><thead>
              <tr>
                <th>星期</th>
                <th>节次</th>
                <th>科目</th>
                <th>{{ auth.user?.role === "student" ? "教师" : "班级" }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in courses" :key="c.weekday + '-' + c.period">
                <td>周{{ "一二三四五"[c.weekday - 1] }}</td>
                <td>第 {{ c.period }} 节</td>
                <td>{{ c.subject }}</td>
                <td>
                  {{ auth.user?.role === "student" ? c.teacher : c.className }}
                </td>
              </tr>
            </tbody></NTable
          >
        </div>
      </NCard>
      <NCard v-if="auth.user?.role === 'student'" title="我的成绩">
        <p v-if="!school.scores.length">暂无已发布成绩</p>
        <div v-else class="scroll">
          <NTable size="small"
            ><thead>
              <tr>
                <th>学期</th>
                <th>考试</th>
                <th>科目</th>
                <th>成绩</th>
                <th>满分</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(s, i) in school.scores" :key="i">
                <td>
                  {{ s.year }}–{{ s.year + 1 }}
                  {{ s.term === 1 ? "上" : "下" }}学期
                </td>
                <td>{{ s.name }}</td>
                <td>{{ s.subject }}</td>
                <td>{{ s.score ?? "缺考" }}</td>
                <td>{{ s.maxScore }}</td>
              </tr>
            </tbody></NTable
          >
        </div>
      </NCard></template
    >
    <p v-if="admin && !shortcuts.length && !overview && !failed">
      请从用户菜单查看个人资料，或联系管理员分配业务权限。
    </p>
  </div>
</template>
<style scoped>
.home {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}
h2,
p {
  margin: 0;
}
.scroll {
  overflow: auto;
}
</style>
