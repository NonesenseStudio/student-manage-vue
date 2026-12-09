<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  NButton,
  NEmpty,
  NIcon,
  NInput,
  NModal,
  NPagination,
  NSpace,
} from "naive-ui";
import { iconNames, menuIcon } from "@/router/menuIcons";

const props = defineProps<{ modelValue?: string | null }>();
const emit = defineEmits<{ "update:modelValue": [value: string | null] }>();
const show = ref(false);
const search = ref("");
const page = ref(1);
const names = ref<string[]>([]);
const pageSize = 48;
const filtered = computed(() => {
  const query = search.value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, "");
  return names.value.filter((name) => name.toLowerCase().includes(query));
});
const visible = computed(() =>
  filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize),
);
watch(search, () => {
  page.value = 1;
});
function open() {
  show.value = true;
  search.value = "";
  page.value = 1;
  names.value = iconNames;
}
function select(name: string) {
  emit("update:modelValue", name);
  show.value = false;
}
</script>

<template>
  <NSpace align="center">
    <NButton @click="open">
      <template v-if="props.modelValue" #icon
        ><NIcon :component="menuIcon(props.modelValue)"
      /></template>
      {{ props.modelValue || "选择图标" }}
    </NButton>
    <NButton
      v-if="props.modelValue"
      text
      @click="emit('update:modelValue', null)"
      >清除</NButton
    >
  </NSpace>
  <NModal
    v-model:show="show"
    preset="card"
    title="选择图标"
    style="width: min(680px, calc(100vw - 32px))"
  >
    <NInput
      v-model:value="search"
      clearable
      placeholder="搜索图标英文名称"
      aria-label="搜索图标英文名称"
    />
    <div class="icon-results">
      <div v-if="visible.length" class="icon-grid">
        <button
          v-for="name in visible"
          :key="name"
          type="button"
          class="icon-choice"
          :aria-label="name"
          :aria-pressed="name === props.modelValue"
          :title="name"
          @click="select(name)"
        >
          <NIcon :component="menuIcon(name)" :size="24" />
          <span>{{ name }}</span>
        </button>
      </div>
      <NEmpty v-else description="没有找到图标" class="icon-empty" />
    </div>
    <div class="icon-pagination">
      <NPagination
        v-if="filtered.length > pageSize"
        v-model:page="page"
        :item-count="filtered.length"
        :page-size="pageSize"
        :page-slot="5"
      />
    </div>
  </NModal>
</template>

<style scoped>
.icon-results {
  height: min(400px, 50vh);
  margin: 16px 0;
  overflow-y: auto;
}
.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 8px;
  align-content: start;
}
.icon-choice {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 10px 4px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.icon-choice:hover,
.icon-choice:focus-visible,
.icon-choice[aria-pressed="true"] {
  border-color: var(--primary-color);
  background: var(--hover-color);
}
.icon-choice span {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
}
.icon-empty {
  height: 100%;
  justify-content: center;
}
.icon-pagination {
  display: flex;
  min-height: 28px;
  justify-content: center;
}
</style>
