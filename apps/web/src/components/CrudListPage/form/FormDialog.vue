<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  NButton,
  NForm,
  NFormItem,
  NModal,
  NSpace,
  NTooltip,
  type FormInst,
} from "naive-ui";
import FormItem from "./FormItem.vue";
import type { CrudRecord, FormItemConfig } from "../types";
import { cloneValue, getValue, isVisible, setValue } from "../utils";

const props = defineProps<{
  visible: boolean;
  items: FormItemConfig[];
  data?: CrudRecord | null;
  initialValues?: CrudRecord;
  isEdit: boolean;
  title: string;
  width?: string | number;
  loading?: boolean;
}>();
const emit = defineEmits<{
  "update:visible": [value: boolean];
  submit: [data: CrudRecord];
}>();
const form = ref<FormInst | null>(null);
const data = ref<CrudRecord>({});
const visibleItems = computed(() =>
  props.items.filter((item) => isVisible(item, data.value, props.isEdit)),
);
watch(
  () => props.visible,
  (open) => {
    if (!open) return;
    data.value = cloneValue(
      props.isEdit ? (props.data ?? {}) : (props.initialValues ?? {}),
    );
    for (const item of props.items) {
      const direct = !props.isEdit
        ? props.initialValues?.[item.field]
        : undefined;
      if (getValue(data.value, item.field) === undefined)
        setValue(
          data.value,
          item.field,
          cloneValue(direct !== undefined ? direct : item.defaultValue),
        );
      if (item.field.includes(".")) delete data.value[item.field];
    }
    void nextTick(() => form.value?.restoreValidation());
  },
);
async function submit() {
  try {
    await form.value?.validate();
  } catch {
    return;
  }
  const result = cloneValue(data.value);
  for (const item of props.items)
    if (!isVisible(item, data.value, props.isEdit))
      setValue(result, item.field, undefined);
  emit("submit", result);
}
</script>

<template>
  <NModal
    :show="visible"
    preset="card"
    :title="title"
    :style="{
      width: typeof width === 'number' ? `${width}px` : (width ?? '640px'),
      maxWidth: 'calc(100vw - 24px)',
    }"
    :mask-closable="false"
    :closable="!loading"
    @update:show="emit('update:visible', $event)"
  >
    <NForm
      ref="form"
      :model="data"
      label-placement="top"
      class="crud-form"
      @submit.prevent="submit"
    >
      <NFormItem
        v-for="item in visibleItems"
        :key="item.field"
        :path="item.field"
        :rule="
          item.rules ??
          (item.required
            ? {
                required: true,
                validator: (_rule, value) =>
                  value === undefined ||
                  value === null ||
                  value === '' ||
                  (Array.isArray(value) && !value.length)
                    ? new Error(`${item.label}不能为空`)
                    : true,
                trigger: ['input', 'change', 'blur'],
              }
            : undefined)
        "
        :style="{ gridColumn: item.span === 24 ? '1 / -1' : undefined }"
      >
        <template #label
          >{{ item.label }}
          <NTooltip v-if="item.tooltip"
            ><template #trigger
              ><span tabindex="0" aria-label="说明">ⓘ</span></template
            >{{ item.tooltip }}</NTooltip
          ></template
        >
        <FormItem
          :config="item"
          :model-value="getValue(data, item.field)"
          :disabled="item.disabled || (isEdit && item.disableOnEdit)"
          :form-data="item.passFormData ? data : undefined"
          @update:model-value="setValue(data, item.field, $event)"
        />
      </NFormItem>
    </NForm>
    <template #footer
      ><NSpace justify="end"
        ><NButton :disabled="loading" @click="emit('update:visible', false)"
          >取消</NButton
        ><NButton type="primary" :loading="loading" @click="submit"
          >保存</NButton
        ></NSpace
      ></template
    >
  </NModal>
</template>

<style scoped>
.crud-form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  align-items: start;
  gap: 0 16px;
  max-height: 60vh;
  overflow-y: auto;
}
</style>
