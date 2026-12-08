<script setup lang="ts">
import {
  NInput,
  NInputNumber,
  NSelect,
  NTreeSelect,
  NDatePicker,
  NSwitch,
  NRadioGroup,
  NRadio,
} from "naive-ui";
import type { CrudRecord, FormItemConfig } from "../types";

defineProps<{
  config: FormItemConfig;
  modelValue?: any;
  disabled?: boolean;
  formData?: CrudRecord;
}>();
const emit = defineEmits<{ "update:modelValue": [value: any] }>();
</script>

<template>
  <NInput
    v-if="!config.type || config.type === 'input' || config.type === 'textarea'"
    :value="modelValue ?? null"
    :type="config.type === 'textarea' ? 'textarea' : 'text'"
    :placeholder="config.placeholder ?? `请输入${config.label}`"
    :disabled="disabled"
    clearable
    v-bind="config.props"
    @update:value="emit('update:modelValue', $event)"
  />
  <NInputNumber
    v-else-if="config.type === 'number'"
    :value="modelValue ?? null"
    :disabled="disabled"
    :placeholder="config.placeholder"
    clearable
    style="width: 100%"
    v-bind="config.props"
    @update:value="emit('update:modelValue', $event)"
  />
  <NSelect
    v-else-if="config.type === 'select'"
    :value="modelValue ?? null"
    :options="config.options ?? []"
    :disabled="disabled"
    :placeholder="config.placeholder ?? `请选择${config.label}`"
    clearable
    v-bind="config.props"
    @update:value="emit('update:modelValue', $event)"
  />
  <NTreeSelect
    v-else-if="config.type === 'tree-select'"
    :value="modelValue ?? null"
    :options="config.treeData ?? []"
    :disabled="disabled"
    :placeholder="config.placeholder ?? `请选择${config.label}`"
    clearable
    v-bind="config.props"
    @update:value="emit('update:modelValue', $event)"
  />
  <NDatePicker
    v-else-if="config.type === 'date' || config.type === 'daterange'"
    :formatted-value="modelValue ?? null"
    :type="config.type"
    value-format="yyyy-MM-dd"
    :disabled="disabled"
    clearable
    style="width: 100%"
    v-bind="config.props"
    @update:formatted-value="emit('update:modelValue', $event)"
  />
  <NSwitch
    v-else-if="config.type === 'switch'"
    :value="modelValue ?? false"
    :disabled="disabled"
    v-bind="config.props"
    @update:value="emit('update:modelValue', $event)"
  />
  <NRadioGroup
    v-else-if="config.type === 'radio'"
    :value="modelValue ?? null"
    :disabled="disabled"
    v-bind="config.props"
    @update:value="emit('update:modelValue', $event)"
  >
    <NRadio
      v-for="option in config.options"
      :key="String(option.value)"
      :value="option.value"
      :disabled="option.disabled"
      >{{ option.label }}</NRadio
    >
  </NRadioGroup>
  <component
    :is="config.component"
    v-else-if="config.type === 'custom' && config.component"
    v-bind="config.props"
    :model-value="modelValue"
    :disabled="disabled"
    :form-data="formData"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
