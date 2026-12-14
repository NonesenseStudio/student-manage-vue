<script setup lang="ts">
import { onBeforeRouteLeave } from "vue-router";
import { computed, ref, watch, onMounted, onUnmounted } from "vue";
import {
  NButton,
  NModal,
  NInput,
  NSelect,
  NSpace,
  NTable,
  useMessage,
} from "naive-ui";
import { apiClient } from "@/api/client";
import { createPerson, type SchoolClass } from "@/api/people";
import { useAuthStore } from "@/stores/auth";
const props = defineProps<{
  classes: SchoolClass[];
  selected?: SchoolClass;
  filters: Record<string, unknown>;
}>();
const emit = defineEmits<{ refresh: [] }>();
const auth = useAuthStore(),
  msg = useMessage();
const open = ref(false),
  busy = ref(false),
  action = ref("import"),
  input = ref(""),
  target = ref<number | null>(null);
const types = computed(() => [
  ...(auth.hasPermission("system:user:add")
    ? [{ value: "import", label: "导入学生" }]
    : []),
  ...(auth.hasPermission("system:user:edit")
    ? [
        { value: "transfer", label: "批量转班" },
        { value: "disable", label: "批量停用" },
      ]
    : []),
]);
const classes = computed(() =>
  props.classes
    .filter((c) => c.archivedYear === null)
    .map((c) => ({ label: c.name, value: c.id })),
);
type Row = {
  username: string;
  name: string;
  classId?: number;
  status: string;
  password?: string;
};
const rows = ref<Row[]>([]),
  completed = ref(false);
watch([action, input, target], () => {
  if (!completed.value) rows.value = [];
});
function start() {
  input.value = "";
  target.value =
    props.selected?.archivedYear === null ? props.selected.id : null;
  action.value = types.value[0]!.value;
  rows.value = [];
  completed.value = false;
  open.value = true;
}
function warn(e: BeforeUnloadEvent) {
  if (open.value && (busy.value || rows.value.some((r) => r.password))) {
    e.preventDefault();
    e.returnValue = true;
  }
}
onBeforeRouteLeave(
  () =>
    !open.value ||
    (!busy.value &&
      (!rows.value.some((r) => r.password) ||
        confirm("离开后无法再次查看临时密码，确认已妥善保存？"))),
);
onMounted(() => window.addEventListener("beforeunload", warn));
onUnmounted(() => window.removeEventListener("beforeunload", warn));
function close() {
  if (busy.value) return;
  if (
    rows.value.some((r) => r.password) &&
    !confirm("关闭后无法再次查看临时密码，确认已妥善保存？")
  )
    return;
  open.value = false;
  rows.value = [];
  input.value = "";
}
function download(title: string, values: (string | number)[][]) {
  const text = values
    .map((line) =>
      line
        .map((v) => {
          const str = String(v);
          return (
            '"' +
            (/^[\s]*[=+@-]/.test(str) ? "'" : "") +
            str.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }),
  );
  const el = document.createElement("a");
  el.href = url;
  el.download = title + ".csv";
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function readFile(e: Event) {
  const el = e.target as HTMLInputElement,
    file = el.files?.[0];
  if (!file) return;
  el.value = "";
  if (file.size > 100000) {
    msg.warning("文件过大，请拆分为每次最多 500 人。");
    return;
  }
  input.value = await file.text();
}
async function preview() {
  const items = input.value
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => l.split(/[\t,]/).map((v) => v.trim().replace(/^"|"$/g, "")));
  if (items[0]?.[0] === "学号") items.shift();
  if (!items.length || items.length > 500) {
    msg.warning("每次请填写 1 至 500 人。");
    return;
  }
  const ids = items.map((line) => line[0] ?? "");
  busy.value = true;
  try {
    const { data } = await apiClient.post<{ items: Row[] }>(
      "/users/student-check",
      { usernames: ids.filter((s) => /^\d{1,64}$/.test(s)) },
    );
    rows.value = items.map(([username = "", name = "", ...extra]) => {
      const current = data.items.find((r) => r.username === username);
      let status = "";
      if (!/^\d{1,64}$/.test(username) || extra.length) status = "格式错误";
      else if (ids.indexOf(username) !== ids.lastIndexOf(username))
        status = "学号重复";
      else if (action.value === "import") {
        if (current) status = "账号已存在";
        else if (!name || name.length > 100) status = "请检查姓名";
      } else if (!current?.classId) status = "未找到学生";
      else if ("disabled" in current && current.disabled) status = "已停用";
      else if (name && name !== current.name) status = "姓名不符";
      else if (action.value === "transfer" && current.classId === target.value)
        status = "已在目标班级";
      return {
        username,
        name: current?.name ?? name,
        classId: current?.classId,
        status,
      };
    });
  } catch {
  } finally {
    busy.value = false;
  }
}
async function submit() {
  if (busy.value || !rows.value.length || rows.value.some((r) => r.status))
    return;
  const label = types.value.find((t) => t.value === action.value)?.label;
  if (!confirm("确认" + label + "（" + rows.value.length + " 人）？")) return;
  busy.value = true;
  try {
    if (action.value === "import") {
      for (const row of rows.value) {
        try {
          const account = await createPerson({
            role: "student",
            username: row.username,
            name: row.name,
            classId: target.value!,
          });
          row.password = account.password;
          row.status = "已创建";
        } catch {
          row.status = "创建未确认，请核对账号";
          break;
        }
      }
      for (const row of rows.value) if (!row.status) row.status = "未处理";
    } else {
      await apiClient.post("/users/student-batch", {
        action: action.value,
        classId: target.value,
        rows: rows.value.map((r) => ({
          username: r.username,
          classId: r.classId,
        })),
      });
      rows.value.forEach((r) => (r.status = "已完成"));
    }
    completed.value = true;
    emit("refresh");
  } catch {
  } finally {
    busy.value = false;
  }
}
async function exportList() {
  if (!confirm("确认导出当前筛选范围的学生姓名、学号、班级及账号状态？"))
    return;
  busy.value = true;
  try {
    const { data } = await apiClient.post("/users/student-export", {
      keyword: props.filters.keyword ?? "",
      disabled: props.filters.disabled,
      classId: props.selected?.id,
    });
    download("学生名单", [
      ["学号", "姓名", "班级", "账号状态"],
      ...data.items.map((r: Row & { className: string; disabled: number }) => [
        r.username,
        r.name,
        r.className,
        r.disabled ? "停用" : "启用",
      ]),
    ]);
  } catch {
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <NButton v-if="types.length" :disabled="busy" @click="start"
    >批量处理学生</NButton
  >
  <NButton
    v-if="
      auth.hasPermission('system:user:export') && filters.role !== 'teacher'
    "
    :disabled="busy"
    @click="exportList"
    >导出学生名单</NButton
  >
  <NModal
    :show="open"
    preset="card"
    title="批量处理学生"
    style="width: min(740px, 94vw)"
    :mask-closable="false"
    :closable="!busy"
    :close-on-esc="false"
    @close="close"
  >
    <NSpace vertical>
      <template v-if="!completed">
        <NSpace>
          <NSelect
            style="width: 160px"
            :disabled="busy"
            :options="types"
            v-model:value="action"
          />
          <NSelect
            style="width: 200px"
            v-if="action !== 'disable'"
            :disabled="busy"
            :options="classes"
            v-model:value="target"
            filterable
            placeholder="选择目标班级"
          />
        </NSpace>
        <p>
          从 Excel 粘贴学号和姓名两列，或选择 UTF-8 CSV 文件。每批最多 500
          人，转班和停用可只填学号。
        </p>
        <input
          type="file"
          accept=".csv,.tsv"
          :disabled="busy"
          @change="readFile"
        />
        <NButton
          text
          type="primary"
          @click="download('学生导入模板', [['学号', '姓名']])"
          >下载模板</NButton
        >
        <NInput
          type="textarea"
          v-model:value="input"
          :disabled="busy"
          placeholder="每行一名学生"
        />
        <NButton
          :loading="busy"
          :disabled="!input.trim() || (action !== 'disable' && !target)"
          @click="preview"
          >核对名单</NButton
        >
      </template>
      <template v-if="rows.length">
        <p>
          共 {{ rows.length }} 人<span v-if="!completed"
            >，需检查 {{ rows.filter((r) => r.status).length }} 人</span
          >
        </p>
        <div style="max-height: 32vh; overflow: auto">
          <NTable size="small"
            ><thead>
              <tr>
                <th>学号</th>
                <th>姓名</th>
                <th>当前班级</th>
                <th>处理结果</th>
                <th v-if="completed && action === 'import'">
                  临时密码（仅显示一次）
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="i">
                <td>{{ r.username }}</td>
                <td>{{ r.name }}</td>
                <td>
                  {{
                    props.classes.find((c) => c.id === r.classId)?.name ?? "—"
                  }}
                </td>
                <td>{{ r.status || "可处理" }}</td>
                <td v-if="completed && action === 'import'">
                  {{ r.password }}
                </td>
              </tr>
            </tbody></NTable
          >
        </div>
        <NButton
          v-if="!completed"
          type="primary"
          :loading="busy"
          :disabled="rows.some((r) => r.status)"
          @click="submit"
          >确认处理</NButton
        >
        <NButton
          v-if="
            !busy &&
            rows.some((r) => r.status && !r.password && r.status !== '已完成')
          "
          @click="
            download('待核对学生', [
              ['学号', '姓名', '原因'],
              ...rows
                .filter((r) => r.status && !r.password)
                .map((r) => [r.username, r.name, r.status]),
            ])
          "
          >下载错误明细</NButton
        >
      </template>
    </NSpace></NModal
  >
</template>
