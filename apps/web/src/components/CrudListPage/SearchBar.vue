<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { NButton, NForm, NFormItem, NSpace } from "naive-ui";
import FormItem from "./form/FormItem.vue";
import type { CrudRecord, SearchItemConfig } from "./types";
import { cloneValue } from "./utils";

const props = defineProps<{ items: SearchItemConfig[] }>();
const emit = defineEmits<{ search: [params: CrudRecord] }>();
const expanded = ref(false);
const values = ref<CrudRecord>({});
const visibleItems = computed(() =>
  props.items.filter((item) => expanded.value || !item.collapsible),
);
function defaults() {
  return Object.fromEntries(
    props.items
      .filter((item) => item.defaultValue !== undefined)
      .map((item) => [item.field, cloneValue(item.defaultValue)]),
  );
}
function search() {
  emit(
    "search",
    Object.fromEntries(
      Object.entries(values.value).filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      ),
    ),
  );
}
function reset() {
  values.value = defaults();
  search();
}
function setValues(params: CrudRecord) {
  values.value = { ...values.value, ...params };
}
watch(
  () => props.items,
  () => {
    values.value = defaults();
  },
  { immediate: true },
);
defineExpose({ setValues, getValues: () => ({ ...values.value }) });
</script>

<template>
  <NForm class="crud-search" label-placement="top" @submit.prevent="search">
    <NFormItem
      v-for="item in visibleItems"
      :key="item.field"
      :label="item.label"
      :show-feedback="false"
    >
      <FormItem
        :config="item"
        :model-value="values[item.field]"
        @update:model-value="values[item.field] = $event"
      />
    </NFormItem>
    <NSpace class="crud-search-actions">
      <NButton type="primary" attr-type="submit">查询</NButton>
      <NButton @click="reset">重置</NButton>
      <NButton
        v-if="items.some((item) => item.collapsible)"
        text
        @click="expanded = !expanded"
        >{{ expanded ? "收起" : "展开" }}</NButton
      >
    </NSpace>
  </NForm>
</template>

<style scoped>
.crud-search {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
  align-items: end;
  gap: 12px 16px;
}
.crud-search-actions {
  padding-bottom: 1px;
}
</style>
