<script setup lang="ts">
import { computed } from "vue";
import { NButton, NResult } from "naive-ui";
import { useRoute, useRouter } from "vue-router";

const props = defineProps<{ code: 403 | 404 | 500 }>();
const route = useRoute();
const router = useRouter();
const details = computed(
  () =>
    ({
      403: { title: "无权访问", description: "当前账号没有访问此页面的权限。" },
      404: {
        title: "页面不存在",
        description: "请检查地址，或返回首页继续访问。",
      },
      500: {
        title: "服务暂时不可用",
        description: "无法获取登录状态，请检查网络或稍后重试。",
      },
    })[props.code],
);

function retry() {
  const target = route.query.retry;
  void router.replace(
    typeof target === "string" &&
      target.startsWith("/") &&
      !target.startsWith("//")
      ? target
      : "/",
  );
}
</script>

<template>
  <main class="error-page">
    <NResult
      :status="String(code) as '403' | '404' | '500'"
      :title="details.title"
      :description="details.description"
    >
      <template #footer>
        <NButton v-if="code === 500" type="primary" @click="retry"
          >重试</NButton
        >
        <NButton v-else type="primary" @click="router.push({ name: 'home' })"
          >返回首页</NButton
        >
      </template>
    </NResult>
  </main>
</template>

<style scoped>
.error-page {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 32px 24px;
  background: var(--page-bg);
}
</style>
