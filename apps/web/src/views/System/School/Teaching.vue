<script setup lang="ts">
import { ref, computed, onMounted, shallowRef } from "vue";
import { NButton, NCard, NInput, NSelect, NTable, useMessage } from "naive-ui";
import { apiClient } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

type Subject = { id: number; name: string; enabled: number };

const data = shallowRef<{ subjects: Subject[] } | null>(null);
const busy = ref(false);
const auth = useAuthStore();
const canEdit = computed(
  () =>
    auth.user?.role === "admin" && auth.hasPermission("school:teaching:edit"),
);
const message = useMessage();

const subjectName = ref(""),
  editingSubject = ref<number | null>(null),
  subjectEnabled = ref(1);

const failed = ref(false);
async function load() {
  try {
    data.value = (await apiClient.get("/teaching/subjects")).data;
    failed.value = false;
  } catch {
    failed.value = true;
  }
}
async function save(action: string, input: Record<string, unknown>) {
  if (busy.value) return false;
  busy.value = true;
  try {
    await apiClient.post(`/teaching/${action}`, input);
    await load();
    message.success("保存成功");
    return true;
  } catch {
    return false;
  } finally {
    busy.value = false;
  }
}

async function saveSubject() {
  if (
    await save(editingSubject.value ? "subject-update" : "subject", {
      id: editingSubject.value,
      name: subjectName.value,
      enabled: subjectEnabled.value,
    })
  ) {
    subjectName.value = "";
    editingSubject.value = null;
    subjectEnabled.value = 1;
  }
}

onMounted(load);
</script>
<template>
  <NButton v-if="failed" @click="load">重新加载科目</NButton>
  <NCard v-else title="科目" size="small">
    <div v-if="canEdit" class="subject-form">
      <NInput
        v-model:value="subjectName"
        maxlength="100"
        placeholder="科目名称"
      /><NSelect
        v-if="editingSubject"
        v-model:value="subjectEnabled"
        class="short"
        :options="[
          { label: '启用', value: 1 },
          { label: '停用', value: 0 },
        ]"
      /><NButton type="primary" :loading="busy" @click="saveSubject">{{
        editingSubject ? "保存科目" : "新增科目"
      }}</NButton
      ><NButton
        v-if="editingSubject"
        @click="
          editingSubject = null;
          subjectName = '';
          subjectEnabled = 1;
        "
        >取消</NButton
      >
    </div>
    <p v-if="data && !data.subjects.length">暂无科目</p>
    <NTable v-else size="small"
      ><thead>
        <tr>
          <th>科目</th>
          <th>状态</th>
          <th v-if="canEdit">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="s in data?.subjects" :key="s.id">
          <td>{{ s.name }}</td>
          <td>{{ s.enabled ? "启用" : "停用" }}</td>
          <td v-if="canEdit">
            <NButton
              text
              @click="
                editingSubject = s.id;
                subjectName = s.name;
                subjectEnabled = s.enabled;
              "
              >编辑</NButton
            >
          </td>
        </tr>
      </tbody></NTable
    >
  </NCard>
</template>
<style scoped>
.short {
  width: 120px;
}
.subject-form {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin: 12px 0;
}
.subject-form :deep(.n-input) {
  width: 200px;
}
</style>
