<script setup lang="ts">
import { ref } from "vue";
import {
  NButton,
  NCard,
  NForm,
  NFormItem,
  NInput,
  NSpace,
  useMessage,
} from "naive-ui";
import { useRouter } from "vue-router";
import { changePassword } from "@/api/auth";

const currentPassword = ref("");
const password = ref("");
const confirmation = ref("");
const loading = ref(false);
const router = useRouter();
const message = useMessage();

async function submit() {
  if (loading.value) return;
  if (!currentPassword.value || password.value.length < 8) {
    message.warning("请输入当前密码，新密码至少 8 个字符。");
    return;
  }
  if (password.value !== confirmation.value) {
    message.warning("两次输入的新密码不一致。");
    return;
  }
  loading.value = true;
  try {
    await changePassword(currentPassword.value, password.value);
    message.success("密码已修改，请重新登录。");
    await router.replace({ name: "login" });
  } catch {
    // Request errors are handled by the API client.
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main class="password-page">
    <NCard title="修改临时密码">
      <NForm @submit.prevent="submit">
        <NFormItem label="当前密码">
          <NInput
            v-model:value="currentPassword"
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'current-password' }"
          />
        </NFormItem>
        <NFormItem label="新密码">
          <NInput
            v-model:value="password"
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'new-password' }"
          />
        </NFormItem>
        <NFormItem label="确认新密码">
          <NInput
            v-model:value="confirmation"
            type="password"
            show-password-on="click"
            :input-props="{ autocomplete: 'new-password' }"
          />
        </NFormItem>
        <NSpace justify="end">
          <NButton attr-type="submit" type="primary" :loading="loading">
            修改密码
          </NButton>
        </NSpace>
      </NForm>
    </NCard>
  </main>
</template>

<style scoped>
.password-page {
  display: grid;
  min-height: 100vh;
  width: min(420px, calc(100% - 32px));
  margin: 0 auto;
  align-items: center;
}
</style>
