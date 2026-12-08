import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
export const useThemeStore = defineStore("theme", () => {
  const saved = localStorage.getItem("theme");
  const preference = ref<"system" | "light" | "dark">(
    saved === "light" || saved === "dark" ? saved : "system",
  );
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const systemDark = ref(media.matches);
  media.addEventListener("change", (event) => {
    systemDark.value = event.matches;
  });
  const dark = computed(
    () =>
      preference.value === "dark" ||
      (preference.value === "system" && systemDark.value),
  );
  watch(preference, (value) => localStorage.setItem("theme", value));
  watch(
    dark,
    (value) => {
      document.documentElement.dataset.theme = value ? "dark" : "light";
      document.documentElement.style.colorScheme = value ? "dark" : "light";
    },
    { immediate: true },
  );
  return { preference, dark };
});
