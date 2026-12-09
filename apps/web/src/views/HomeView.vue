<script setup lang="ts">
import { computed, onMounted, shallowRef } from "vue";
import { NCard, NGrid, NGridItem, NStatistic } from "naive-ui";
import { RouterLink } from "vue-router";
import { apiClient } from "@/api/client";
import { useAuthStore } from "@/stores/auth";
import { useNavigationStore } from "@/stores/navigation";
const auth = useAuthStore();
const navigation = useNavigationStore();
const teachingPath = computed(
  () =>
    navigation.data.menus.find(
      (menu) => menu.component === "/System/School/Teaching.vue",
    )?.path,
);
const overview = shallowRef<{
  students: number;
  teachers: number;
  classes: number;
  academicYear: number;
} | null>(null);
onMounted(async () => {
  if (!auth.hasPermission("school:teaching:list")) return;
  try {
    overview.value = (await apiClient.get("/teaching/overview")).data;
  } catch {
    /* The API client displays errors. */
  }
});
</script>
<template>
  <div>
    <h1>学生信息管理系统</h1>
    <p v-if="overview">
      当前学年：{{ overview.academicYear }}–{{ overview.academicYear + 1 }}
    </p>
    <NGrid
      v-if="overview"
      cols="1 s:3"
      responsive="screen"
      :x-gap="16"
      :y-gap="16"
    >
      <NGridItem
        ><NCard><NStatistic label="学生" :value="overview.students" /></NCard
      ></NGridItem>
      <NGridItem
        ><NCard><NStatistic label="教师" :value="overview.teachers" /></NCard
      ></NGridItem>
      <NGridItem
        ><NCard><NStatistic label="在用班级" :value="overview.classes" /></NCard
      ></NGridItem>
    </NGrid>
    <p v-if="teachingPath">
      <RouterLink :to="teachingPath">进入教学管理</RouterLink>
    </p>
  </div>
</template>
