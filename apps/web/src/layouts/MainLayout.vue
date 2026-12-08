<script setup lang="ts">
import {
  NButton,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NLayoutSider,
} from "naive-ui";
import { ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import logoUrl from "@/assets/logo.svg?no-inline";
import ThemeSelect from "@/components/ThemeSelect.vue";
import { useAuthStore } from "@/stores/auth";

const auth = useAuthStore();
const router = useRouter();
const loggingOut = ref(false);

async function logout() {
  if (loggingOut.value) return;
  loggingOut.value = true;
  try {
    await auth.logout();
  } catch {
    return;
  } finally {
    loggingOut.value = false;
  }
  await router.replace({ name: "login" });
}
</script>

<template>
  <NLayout class="main-layout" has-sider>
    <NLayoutSider class="sidebar" width="var(--sidebar-width)" bordered>
      <div class="brand">
        <img class="brand-logo" :src="logoUrl" width="24" height="24" alt="" />
        <span>学生管理</span>
      </div>
      <nav aria-label="主导航">
        <RouterLink class="nav-link" to="/" exact-active-class="active">
          首页
        </RouterLink>
        <template v-if="auth.user?.role === 'admin'">
          <RouterLink class="nav-link" to="/users" active-class="active"
            >用户管理</RouterLink
          >
          <RouterLink class="nav-link" to="/roles" active-class="active"
            >角色管理</RouterLink
          >
        </template>
        <NButton
          v-if="auth.user"
          class="logout"
          text
          :loading="loggingOut"
          @click="logout"
        >
          退出登录
        </NButton>
      </nav>
    </NLayoutSider>
    <NLayout class="workspace">
      <NLayoutHeader class="header" bordered
        ><span>学生信息管理系统</span><ThemeSelect
      /></NLayoutHeader>
      <NLayoutContent
        class="content"
        content-style="padding: var(--content-padding)"
      >
        <main><slot /></main>
      </NLayoutContent>
    </NLayout>
  </NLayout>
</template>

<style scoped>
.main-layout {
  --sidebar-width: 220px;
  --content-padding: 24px;
  min-height: 100vh;
  min-height: 100dvh;
}

.sidebar {
  padding: 24px 16px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px 24px;
  font-size: 18px;
  font-weight: 700;
}

.brand-logo {
  flex: none;
}

.nav-link {
  display: block;
  padding: 10px 12px;
  border-radius: 6px;
  color: var(--text-muted);
  text-decoration: none;
}

.nav-link:hover,
.nav-link.active {
  background: var(--nav-hover);
  color: #2563eb;
}

.nav-link:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}

.logout {
  margin: 12px;
}

.workspace {
  flex: 1;
  min-width: 0;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 64px;
  padding: 0 24px;
  font-weight: 600;
}

.content {
  background: var(--page-bg);
  min-height: calc(100vh - 64px);
  min-height: calc(100dvh - 64px);
}

@media (max-width: 600px) {
  .main-layout {
    --sidebar-width: 96px;
    --content-padding: 24px 16px;
  }

  .sidebar {
    padding: 20px 8px;
  }

  .brand {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 0 4px 20px;
    font-size: 16px;
  }

  .header {
    padding-right: 16px;
    padding-left: 16px;
  }
}
</style>
