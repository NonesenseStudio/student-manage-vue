# 通用增删改查列表组件

`apps/web/src/components/CrudListPage/index.vue` 基于 Naive UI，供业务页面组合查询、列表、分页和新增/编辑表单。组件不定义业务接口、权限或字段；接口必须由业务页面或适配器提供。应用需有 `NMessageProvider`，现有 `App.vue` 已提供。

主布局中列表占满可用高度，表格数据区域独立滚动，查询栏、工具栏和分页保持可见。视口高度不足以容纳这些控件时，页面仍可滚动以保证操作可达。

```vue
<script setup lang="ts">
import { ref } from "vue";
import CrudListPage from "@/components/CrudListPage/index.vue";
import type {
  ColumnConfig,
  FormItemConfig,
  SearchItemConfig,
} from "@/components/CrudListPage/types";

const page = ref<InstanceType<typeof CrudListPage> | null>(null);
const searchItems: SearchItemConfig[] = [{ field: "name", label: "姓名" }];
const formItems: FormItemConfig[] = [
  { field: "name", label: "姓名", required: true },
];
const columns: ColumnConfig[] = [
  { type: "index", label: "序号", width: 70 },
  { prop: "name", label: "姓名" },
  {
    type: "action",
    label: "操作",
    width: 160,
    actions: [
      {
        label: "编辑",
        onClick: (row) => {
          void page.value?.openEditDialog(row);
        },
      },
      {
        label: "删除",
        type: "danger",
        onClick: (row) => page.value?.handleDelete(row.id),
      },
    ],
  },
];
// 以下方法由业务页面实现；此处名称仅示意，不代表项目已有学生接口。
// const api = { page, create, update, delete: remove, detail };
</script>

<template>
  <CrudListPage
    ref="page"
    :api="api"
    :columns="columns"
    :search-items="searchItems"
    :form-items="formItems"
    add-title="新增学生"
    edit-title="编辑学生"
  />
</template>
```

## 接口约定

- 分页调用 `api.page({ ...filters, pageNum, pageSize })`，返回 `{ data: { records, total } }`；`pagination=false` 时调用 `api.list(filters)`，返回 `{ data: rows }`。`fetchData` 可替代查询方法。接口格式不一致时由页面适配，Axios 的 `response.data` 可能还需要拆一层。
- 新增使用 `api.create(data)`，编辑使用 `api.update(originalRow[idField], data)`，详情使用 `api.detail(row[idField])` 并返回 `{ data: detail }`。`idField` 默认 `id`，也用于表格行键。未提供详情方法时以行数据编辑；详情失败时不会打开表单。
- `handleDelete(value)` 确认后将传入的值原样交给 `api.delete(value)`；`addMethod`、`editMethod`、`deleteMethod` 和 `detailMethod` 可分别覆盖默认请求。所有写入方法需以 Promise 拒绝表示失败。
- `deleteContent` 可覆盖删除确认文案，用于提示业务数据关联和删除影响。
- 树形数据（行含 `children`）可设置 `autoExpandTree`，带子级的行在每次数据刷新后自动全部展开；再设置 `showExpandToggle` 会在工具栏刷新按钮旁显示“展开全部/折叠全部”按钮，展开状态由组件维护。
- 查询、翻页和保存由组件发起；`search`、`page-change` 仅用于通知，不应再次请求。请求错误触发 `error` 事件；现有 Axios 拦截器默认负责提示，静默请求或非 Axios 错误需由调用方处理。
- 搜索初始值和重置使用 `defaultValue`，查询及页大小变化返回第一页；`setSearchParams` 合并条件、同步搜索控件并查询第一页。并发查询仅接受最后一次请求的结果。
- `ref` 方法：`refresh()`、`openAddDialog(initialValues?)`、`openEditDialog(row)`、`closeDialog()`、`handleDelete(value)`、`setSearchParams(params)`。可使用 `header`、`aside`、`toolbar-left`、`toolbar-right` 和列配置的具名插槽，列插槽及 `action` 插槽接收 `{ row }`。

## 字段及扩展

表单字段支持点路径、默认值、`visible(data, { isEdit })`、`required`、Naive UI `rules`、`disabled` 和 `disableOnEdit`。隐藏字段不参与校验，提交时其值设为 `undefined`；表单数据应为普通 JSON 对象。新增初始值可以是嵌套对象，也可以使用点路径键。`span: 24` 使字段占整行。

控件支持 `input`、`textarea`、`number`、`select`、`tree-select`、`date`、`daterange`、`switch`、`radio` 和 `custom`，日期值默认使用 `yyyy-MM-dd` 字符串。`props` 直接传给 Naive UI 控件。自定义组件接收 `modelValue`、`disabled`，并通过 `update:modelValue` 更新；`passFormData` 可额外传入 `formData`。上传、远程排序、选择和展开行尚无通用协议，应按业务需要再设计。

操作列需显式配置 `type: 'action'` 和回调，支持 `actions`、`dropdownActions` 和按行判断的 `show`。前端操作可见性不能替代服务端授权。页面需在真实业务接口和数据形态确定后验证字段校验、筛选、分页及增删改流程。
