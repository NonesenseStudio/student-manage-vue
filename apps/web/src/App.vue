<script setup lang="ts">
import {
  NConfigProvider,
  NGlobalStyle,
  NMessageProvider,
  darkTheme,
  dateZhCN,
  zhCN,
  type GlobalThemeOverrides,
} from "naive-ui";
import { RouterView, useRoute } from "vue-router";
import { computed } from "vue";
import ApiErrorNotifier from "@/components/ApiErrorNotifier";
import BlankLayout from "@/layouts/BlankLayout.vue";
import MainLayout from "@/layouts/MainLayout.vue";
import { useThemeStore } from "@/stores/theme";
const route = useRoute();
const theme = useThemeStore();
const layout = computed(() =>
  route.meta.layout === "blank" ? BlankLayout : MainLayout,
);
const themeOverrides = computed<GlobalThemeOverrides>(() => ({
  common: theme.dark
    ? {
        primaryColor: "#60a5fa",
        primaryColorHover: "#93c5fd",
        primaryColorPressed: "#3b82f6",
        primaryColorSuppl: "#60a5fa",
      }
    : {
        primaryColor: "#2563eb",
        primaryColorHover: "#3b82f6",
        primaryColorPressed: "#1d4ed8",
        primaryColorSuppl: "#2563eb",
      },
}));
</script>
<template>
  <NConfigProvider
    :locale="zhCN"
    :date-locale="dateZhCN"
    :theme="theme.dark ? darkTheme : null"
    :theme-overrides="themeOverrides"
  >
    <NGlobalStyle />
    <NMessageProvider>
      <ApiErrorNotifier />
      <RouterView v-slot="{ Component }">
        <component :is="layout">
          <Transition name="page" mode="out-in">
            <div :key="route.path" class="page-transition">
              <component :is="Component" />
            </div>
          </Transition>
        </component>
      </RouterView>
    </NMessageProvider>
  </NConfigProvider>
</template>
