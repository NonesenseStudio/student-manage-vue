<script setup lang="ts">
import {
  NButton,
  NForm,
  NFormItem,
  NInput,
  type FormInst,
  type FormRules,
} from "naive-ui";
import { onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { getCaptcha, type Captcha } from "@/api/captcha";
import logoUrl from "@/assets/logo.svg?no-inline";
import ThemeSelect from "@/components/ThemeSelect.vue";
import { useAuthStore } from "@/stores/auth";
const form = reactive({ username: "", password: "", captcha: "" });
const formRef = ref<FormInst | null>(null);
const rules: FormRules = {
  username: {
    required: true,
    whitespace: true,
    message: "请输入用户名",
    trigger: ["input", "blur"],
  },
  password: {
    required: true,
    message: "请输入密码",
    trigger: ["input", "blur"],
  },
  captcha: {
    required: true,
    whitespace: true,
    message: "请输入验证码",
    trigger: ["input", "blur"],
  },
};
const captcha = ref<Captcha | null>(null);
const loading = ref(false);
const submitting = ref(false);
const error = ref("");
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
async function refreshCaptcha() {
  loading.value = true;
  error.value = "";
  captcha.value = null;
  form.captcha = "";
  try {
    captcha.value = await getCaptcha();
  } catch (cause) {
    error.value =
      cause instanceof Error
        ? cause.message
        : "验证码加载失败，请检查服务是否启动并重试。";
  } finally {
    loading.value = false;
  }
}
async function submit() {
  if (!formRef.value || !captcha.value || loading.value || submitting.value)
    return;
  submitting.value = true;
  try {
    try {
      await formRef.value.validate();
    } catch {
      return;
    }
    try {
      await auth.login({
        username: form.username.trim(),
        password: form.password,
        captchaId: captcha.value.id,
        captcha: form.captcha,
      });
    } catch {
      await refreshCaptcha();
      return;
    }
    const redirect = route.query.redirect;
    if (typeof redirect === "string" && /^\/(?![\/\\])/.test(redirect)) {
      await router.replace(redirect);
    } else {
      await router.replace({ name: "home" });
    }
  } finally {
    submitting.value = false;
  }
}
onMounted(refreshCaptcha);
</script>
<template>
  <main class="login-page">
    <div class="login-wrap">
      <section class="login-card" aria-labelledby="login-title">
        <div class="intro">
          <img :src="logoUrl" width="40" height="40" alt="" />
          <h1 id="login-title">登录</h1>
          <p>使用你的账号登录学生信息管理系统</p>
        </div>
        <div class="form-area">
          <NForm
            ref="formRef"
            :model="form"
            :rules="rules"
            :show-require-mark="false"
            @submit.prevent="submit"
          >
            <NFormItem label="用户名" path="username">
              <NInput
                v-model:value="form.username"
                round
                placeholder="请输入用户名"
                :input-props="{ autocomplete: 'username' }"
              />
            </NFormItem>
            <NFormItem label="密码" path="password">
              <NInput
                v-model:value="form.password"
                round
                type="password"
                show-password-on="click"
                placeholder="请输入密码"
                :input-props="{ autocomplete: 'current-password' }"
              />
            </NFormItem>
            <NFormItem label="验证码" path="captcha">
              <div class="captcha-row">
                <NInput
                  v-model:value="form.captcha"
                  round
                  placeholder="请输入验证码"
                  :input-props="{ autocomplete: 'off' }"
                  maxlength="4"
                />
                <button
                  class="captcha-button"
                  type="button"
                  :disabled="loading || submitting"
                  aria-label="刷新验证码"
                  @click="refreshCaptcha"
                >
                  <img
                    v-if="captcha"
                    :src="captcha.image"
                    alt="图形验证码，点击刷新"
                  />
                  <span v-else>{{ loading ? "加载中" : "点击重试" }}</span>
                </button>
              </div>
            </NFormItem>
            <p v-if="error" class="error" role="alert">{{ error }}</p>
            <div class="actions">
              <NButton
                type="primary"
                attr-type="submit"
                :disabled="loading || !captcha"
                :loading="submitting"
                round
              >
                登录
              </NButton>
            </div>
          </NForm>
        </div>
      </section>
      <footer class="login-footer">
        <span>学生信息管理系统</span><ThemeSelect />
      </footer>
    </div>
  </main>
</template>
<style scoped>
.login-page {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 32px 24px;
  background: var(--page-bg);
}
.login-wrap {
  width: min(100%, 960px);
}
.login-card {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 56px;
  min-height: 430px;
  padding: 48px;
  border-radius: 28px;
  background: var(--surface);
  box-shadow: 0 8px 32px var(--shadow);
}
.intro h1 {
  margin: 24px 0 8px;
  font-size: 36px;
  line-height: 1.2;
  font-weight: 500;
}
.intro p {
  margin: 0;
  color: var(--text-muted);
}
.form-area {
  align-self: center;
}
.captcha-row {
  display: flex;
  align-items: center;
  width: 100%;
  gap: 10px;
}
.captcha-button {
  flex: 0 0 126px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--border);
  color: var(--text-muted);
  cursor: pointer;
  overflow: hidden;
}
.captcha-button img {
  display: block;
  width: 100%;
  height: 100%;
}
.captcha-button:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
.error {
  margin: 0;
  color: #d03050;
  font-size: 13px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}
.login-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 24px;
  color: var(--text-muted);
  font-size: 13px;
}
@media (max-width: 700px) {
  .login-page {
    align-items: start;
    padding: 20px 16px;
  }
  .login-card {
    grid-template-columns: 1fr;
    gap: 32px;
    padding: 32px 24px;
  }
  .intro h1 {
    font-size: 30px;
  }
  .login-footer {
    padding: 16px 8px;
  }
}
</style>
