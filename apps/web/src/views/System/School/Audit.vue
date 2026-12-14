<script setup lang="ts">
import { onMounted, ref } from "vue";
import { NCard, NTable, NButton, NSpace } from "naive-ui";
import { apiClient } from "@/api/client";
const rows = ref<
  {
    id: number;
    createdAt: string;
    actor: string;
    action: string;
    target: string;
    previous: string | null;
    current: string | null;
  }[]
>([]);
const loading = ref(false),
  more = ref(false),
  page = ref(1),
  failed = ref(false);
async function load(n: number) {
  loading.value = true;
  try {
    const { data } = await apiClient.get("/exams/audit", {
      params: { page: n },
    });
    rows.value = data.items;
    more.value = data.more;
    page.value = n;
    failed.value = false;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(() => load(1));
</script>
<template>
  <NCard title="操作日志">
    <template #header-extra
      ><NButton :loading="loading" @click="load(1)">刷新</NButton></template
    >
    <p v-if="failed">加载失败，请刷新重试。</p>
    <p v-else-if="!loading && !rows.length">暂无操作记录</p>
    <div v-else style="overflow: auto">
      <NTable size="small"
        ><thead>
          <tr>
            <th>操作时间</th>
            <th>操作人</th>
            <th>操作</th>
            <th>对象</th>
            <th>变更前</th>
            <th>变更后</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td>
              {{
                new Date(row.createdAt.replace(" ", "T") + "Z").toLocaleString()
              }}
            </td>
            <td>{{ row.actor }}</td>
            <td>{{ row.action }}</td>
            <td>{{ row.target }}</td>
            <td>{{ row.previous ?? "—" }}</td>
            <td>{{ row.current ?? "—" }}</td>
          </tr>
        </tbody></NTable
      >
    </div>
    <NSpace style="margin-top: 16px" align="center"
      ><NButton :disabled="loading || page === 1" @click="load(page - 1)"
        >上一页</NButton
      >第 {{ page }} 页<NButton
        :disabled="loading || !more"
        @click="load(page + 1)"
        >下一页</NButton
      ></NSpace
    >
  </NCard>
</template>
