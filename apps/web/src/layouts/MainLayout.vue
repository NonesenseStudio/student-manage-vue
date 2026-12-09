<script setup lang="ts">
import {
  NAvatar,
  NButton,
  NDropdown,
  NDescriptions,
  NDescriptionsItem,
  NForm,
  NFormItem,
  NInput,
  NModal,
  NRadioButton,
  NRadioGroup,
  NSpace,
  useMessage,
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
import PersonOutline from "@vicons/ionicons5/es/PersonOutline";
import ChevronDownOutline from "@vicons/ionicons5/es/ChevronDownOutline";
import MenuOutline from "@vicons/ionicons5/es/MenuOutline";
import logoUrl from "@/assets/logo.svg?no-inline";
import { changePassword, getProfile, type Profile } from "@/api/auth";
import { useAuthStore } from "@/stores/auth";
import { useThemeStore } from "@/stores/theme";
import { useNavigationStore } from "@/stores/navigation";
import { menuPages } from "@/router/menuPages";
import { menuIcon } from "@/router/menuIcons";
import type { MenuTree } from "../../../../shared/menu";

const auth = useAuthStore();
const theme = useThemeStore();
const navigation = useNavigationStore();
const router = useRouter();
const route = useRoute();
const loggingOut = ref(false);
const collapsed = ref(false);
const message = useMessage();
const passwordOpen = ref(false);
const profileOpen = ref(false);
const profileLoading = ref(false);
const profile = ref<Profile | null>(null);
const settingsOpen = ref(false);
const currentPassword = ref("");
const password = ref("");
const confirmation = ref("");
const changingPassword = ref(false);
const userOptions = [
  { label: "个人中心", key: "profile" },
  { label: "修改密码", key: "password" },
  { label: "系统设置", key: "settings" },
  { label: "退出登录", key: "logout" },
];

function closePassword() {
  if (changingPassword.value) return;
  passwordOpen.value = false;
  currentPassword.value = "";
  password.value = "";
  confirmation.value = "";
}

function selectUserOption(key: string) {
  if (key === "profile") void openProfile();
  else if (key === "password") passwordOpen.value = true;
  else if (key === "settings") settingsOpen.value = true;
  else if (key === "logout") void logout();
}

async function openProfile() {
  profileOpen.value = true;
  profile.value = null;
  profileLoading.value = true;
  try {
    profile.value = await getProfile();
  } catch {
    // Request errors are handled by the API client.
  } finally {
    profileLoading.value = false;
  }
}

async function submitPassword() {
  if (changingPassword.value) return;
  if (!currentPassword.value || password.value.length < 8) {
    message.warning("请输入当前密码，新密码至少 8 个字符。");
    return;
  }
  if (password.value !== confirmation.value) {
    message.warning("两次输入的新密码不一致。");
    return;
  }
  changingPassword.value = true;
  try {
    await changePassword(currentPassword.value, password.value);
    message.success("密码已修改，请重新登录。");
    await router.replace({ name: "login" });
  } catch {
    // Request errors are handled by the API client.
  } finally {
    changingPassword.value = false;
  }
}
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
        <div class="header-actions">
          <NDropdown
            v-if="auth.user"
            trigger="click"
            :options="userOptions"
            @select="selectUserOption"
          >
            <NButton
              text
              class="user-trigger"
              :disabled="loggingOut"
              aria-label="用户菜单"
            >
              <NAvatar round size="small"
                ><NIcon :component="PersonOutline"
              /></NAvatar>
              <span class="username">{{ auth.user.username }}</span>
              <NIcon :component="ChevronDownOutline" />
            </NButton>
          </NDropdown>
        </div>
      </NLayoutHeader>
      <NLayoutContent
        class="content"
        content-style="padding: var(--content-padding)"
      >
        <main><slot /></main>
      </NLayoutContent>
    </NLayout>
  </NLayout>
  <NModal
    v-model:show="profileOpen"
    preset="card"
    title="个人中心"
    style="width: min(480px, calc(100vw - 32px))"
  >
    <p v-if="profileLoading">正在加载个人信息…</p>
    <NDescriptions
      v-else-if="profile"
      :column="1"
      bordered
      label-placement="left"
    >
      <NDescriptionsItem label="姓名">{{
        profile.name || (profile.role === "admin" ? "—" : "未建档")
      }}</NDescriptionsItem>
      <NDescriptionsItem label="登录名">{{
        profile.username
      }}</NDescriptionsItem>
      <NDescriptionsItem label="身份">{{
        { admin: "管理员", teacher: "教师", student: "学生" }[profile.role]
      }}</NDescriptionsItem>
      <NDescriptionsItem v-if="profile.role === 'student'" label="所属班级">{{
        profile.studentClass || "未设置"
      }}</NDescriptionsItem>
      <template v-if="profile.role === 'teacher'">
        <NDescriptionsItem label="班主任班级">{{
          profile.headClass || "无"
        }}</NDescriptionsItem>
        <NDescriptionsItem label="任课班级">{{
          profile.teachingClasses.join("、") || "无"
        }}</NDescriptionsItem>
      </template>
    </NDescriptions>
    <div v-else>
      <p>个人信息加载失败。</p>
      <NButton @click="openProfile">重试</NButton>
    </div>
    <template #footer>
      <NButton
        @click="
          profileOpen = false;
          passwordOpen = true;
        "
        >修改密码</NButton
      >
    </template>
  </NModal>
  <NModal
    v-model:show="settingsOpen"
    preset="card"
    title="系统设置"
    style="
      width: min(480px, calc(100vw - 32px));
      height: min(320px, calc(100dvh - 32px));
      overflow: auto;
    "
  >
    <div class="settings-row">
      <span id="color-mode-label">颜色模式</span>
      <NRadioGroup
        v-model:value="theme.preference"
        aria-labelledby="color-mode-label"
      >
        <NRadioButton value="system">跟随系统</NRadioButton>
        <NRadioButton value="light">浅色</NRadioButton>
        <NRadioButton value="dark">深色</NRadioButton>
      </NRadioGroup>
    </div>
  </NModal>
  <NModal
    :show="passwordOpen"
    preset="card"
    title="修改密码"
    style="width: min(420px, calc(100vw - 32px))"
    :mask-closable="!changingPassword"
    :closable="!changingPassword"
    :close-on-esc="!changingPassword"
    @update:show="closePassword"
  >
    <NForm @submit.prevent="submitPassword">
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
        <NButton :disabled="changingPassword" @click="closePassword"
          >取消</NButton
        >
        <NButton attr-type="submit" type="primary" :loading="changingPassword"
          >修改密码</NButton
        >
      </NSpace>
    </NForm>
  </NModal>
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

.header-actions {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.user-trigger :deep(.n-button__content) {
  gap: 8px;
}

.username {
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
