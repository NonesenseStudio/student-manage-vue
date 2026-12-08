import { useMessage } from "naive-ui";
import { defineComponent, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { setApiErrorHandlers } from "@/api/client";
import { useAuthStore } from "@/stores/auth";

export default defineComponent({
  setup() {
    const message = useMessage();
    const router = useRouter();
    const auth = useAuthStore();

    const unregister = setApiErrorHandlers({
      notify: (text) => message.error(text),
      onUnauthorized() {
        if (!auth.user) return false;
        auth.user = null;
        if (router.currentRoute.value.name !== "login") {
          void router.replace({ name: "login" }).catch(() => {});
        }
        return true;
      },
    });

    onUnmounted(unregister);
    return () => null;
  },
});
