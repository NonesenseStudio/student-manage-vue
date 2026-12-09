<script setup lang="ts">
import {
  NButton,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NLayoutSider,
  NMenu,
  NIcon,
  type MenuOption,
} from "naive-ui";
import { computed, h, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import HomeOutline from "@vicons/ionicons5/es/HomeOutline";
import DocumentTextOutline from "@vicons/ionicons5/es/DocumentTextOutline";
import FolderOutline from "@vicons/ionicons5/es/FolderOutline";
import LogOutOutline from "@vicons/ionicons5/es/LogOutOutline";
import MenuOutline from "@vicons/ionicons5/es/MenuOutline";
import logoUrl from "@/assets/logo.svg?no-inline";
import ThemeSelect from "@/components/ThemeSelect.vue";
import { useAuthStore } from "@/stores/auth";
import { useNavigationStore } from "@/stores/navigation";
import { menuPages } from "@/router/menuPages";
import { menuIcon } from "@/router/menuIcons";
import type { MenuTree } from "../../../../shared/menu";

const auth = useAuthStore();
const navigation = useNavigationStore();
const router = useRouter();
const route = useRoute();
const loggingOut = ref(false);
const collapsed = ref(false);
const selectedMenu = computed(
  () => route.meta.menuId ?? (route.name === "home" ? "home" : null),
);
const options = computed<MenuOption[]>(() => {
  function children(menus: MenuTree[]): MenuOption[] {
    return menus
      .filter((menu) => !menu.hidden)
      .flatMap<MenuOption>((menu) => {
        const icon =
          (menu.icon && menuIcon(menu.icon)) ||
          (menu.type === "group" ? FolderOutline : DocumentTextOutline);
        const option: MenuOption = {
          key: menu.id,
          label: menu.title,
          icon: () => h(NIcon, null, () => h(icon)),
        };
        if (menu.type === "group") {
          const nested = children(menu.children ?? []);
          return nested.length ? [{ ...option, children: nested }] : [];
        }
        const { path, component } = menu;
        if (!path || !component || !menuPages.has(component)) return [];
        return [
          {
            ...option,
            label: () => h(RouterLink, { to: path }, () => menu.title),
          },
        ];
      });
  }
  return [
    {
      key: "home",
      label: () => h(RouterLink, { to: "/" }, () => "首页"),
      icon: () => h(NIcon, null, () => h(HomeOutline)),
    },
    ...children(navigation.data.tree),
  ];
});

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
    <NLayoutSider
      :class="{ collapsed }"
      width="var(--sidebar-width)"
      collapse-mode="width"
      :collapsed="collapsed"
      :collapsed-width="64"
      :content-style="
        collapsed ? 'padding: 24px 8px' : 'padding: var(--sidebar-padding)'
      "
      bordered
    >
      <div class="brand">
        <img class="brand-logo" :src="logoUrl" width="24" height="24" alt="" />
        <span v-if="!collapsed">学生管理</span>
      </div>
      <nav id="main-navigation" aria-label="主导航">
        <NMenu
          :options="options"
          :value="selectedMenu"
          :indent="12"
          :collapsed-width="48"
        />
        <NButton
          v-if="auth.user"
          class="logout"
          text
          :loading="loggingOut"
          :aria-label="collapsed ? '退出登录' : undefined"
          :title="collapsed ? '退出登录' : undefined"
          @click="logout"
        >
          <NIcon v-if="collapsed" :component="LogOutOutline" size="20" />
          <template v-else>退出登录</template>
        </NButton>
      </nav>
    </NLayoutSider>
    <NLayout
      class="workspace"
      content-style="display: flex; flex-direction: column"
    >
      <NLayoutHeader class="header" bordered>
        <div class="header-title">
          <NButton
            text
            :aria-label="collapsed ? '展开侧边栏' : '折叠侧边栏'"
            :title="collapsed ? '展开侧边栏' : '折叠侧边栏'"
            :aria-expanded="!collapsed"
            aria-controls="main-navigation"
            @click="collapsed = !collapsed"
          >
            <NIcon :component="MenuOutline" size="22" />
          </NButton>
          <span>{{ route.meta.title ?? "学生信息管理系统" }}</span>
        </div>
        <ThemeSelect />
      </NLayoutHeader>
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
  --sidebar-padding: 24px 16px;
  --content-padding: 24px;
  height: 100vh;
  height: 100dvh;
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

.collapsed .brand {
  justify-content: center;
  padding-right: 0;
  padding-left: 0;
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
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  min-height: 64px;
  padding: 0 24px;
  font-weight: 600;
}

.header-title {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.content {
  background: var(--page-bg);
  min-height: 0;
}

.content main {
  height: 100%;
}

@media (max-width: 600px) {
  .main-layout {
    --sidebar-width: 124px;
    --sidebar-padding: 20px 8px;
    --content-padding: 24px 16px;
  }

  .brand {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 0 4px 20px;
    font-size: 16px;
  }

  .collapsed .brand {
    align-items: center;
  }

  .n-layout-sider:not(.collapsed) nav :deep(.n-menu-item-content__icon) {
    display: none;
  }

  .header {
    padding-right: 16px;
    padding-left: 16px;
  }
}
</style>
