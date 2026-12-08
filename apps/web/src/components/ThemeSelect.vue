<script setup lang="ts">
import { NSelect } from "naive-ui";
import { useThemeStore } from "@/stores/theme";
const theme = useThemeStore();
const options = [
  { label: "跟随系统", value: "system" },
  { label: "浅色", value: "light" },
  { label: "深色", value: "dark" },
];
</script>
<template>
  <NSelect
    v-model:value="theme.preference"
    aria-label="主题"
    :options="options"
    class="theme-select"
  />
</template>
<style scoped>
.theme-select {
  width: 120px;
}
</style>
