<script setup lang="ts">
import { NDatePicker } from "naive-ui";
import { maxSchoolYear, minSchoolYear } from "../../../../shared/school";

defineProps<{ modelValue?: number | null; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: number | null] }>();

function isDateDisabled(timestamp: number) {
  const year = new Date(timestamp).getFullYear();
  return year < minSchoolYear || year > maxSchoolYear;
}
</script>

<template>
  <NDatePicker
    type="year"
    :formatted-value="modelValue == null ? null : String(modelValue)"
    value-format="yyyy"
    :year-range="[minSchoolYear, maxSchoolYear]"
    :is-date-disabled="isDateDisabled"
    :disabled="disabled"
    placeholder="请选择年份"
    input-readonly
    clearable
    style="width: 100%"
    @update:formatted-value="
      emit('update:modelValue', $event === null ? null : Number($event))
    "
  />
</template>
