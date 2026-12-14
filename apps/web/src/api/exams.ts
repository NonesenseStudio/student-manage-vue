import { ref, shallowRef, onMounted, computed } from "vue";
import { apiClient } from "./client";
export const states = {
  draft: "草稿",
  open: "录入中",
  review: "待发布",
  published: "已发布",
  archived: "已归档",
};
type Item = { id: number; name: string };
type Exam = Item & { state: keyof typeof states; total: number; done: number };
type Data = {
  year: number;
  exams: Exam[];
  subjects: (Item & { examId: number; maxScore: number })[];
  classes: (Item & { subjectId?: number })[];
  options: Item[];
};
export const terms = [
  { label: "上学期", value: 1 },
  { label: "下学期", value: 2 },
];
export const options = (items: Item[] = []) =>
  items.map((i) => ({ label: i.name, value: i.id }));
export function useExams(section: "exam" | "score") {
  const year = ref<number | null>(null),
    term = ref(1),
    loading = ref(false),
    failed = ref(false);
  const data = shallowRef<Data>();
  const examId = ref<number | null>(null);
  const selected = computed(() =>
    data.value?.exams.find((e) => e.id === examId.value),
  );
  const subjects = computed(
    () => data.value?.subjects.filter((s) => s.examId === examId.value) ?? [],
  );
  async function load() {
    loading.value = true;
    failed.value = false;
    try {
      const result = await apiClient.get<Data>("/exams/" + section, {
        params: { year: year.value, term: term.value },
      });
      data.value = result.data;
      year.value = result.data.year;
      if (!selected.value) examId.value = null;
    } catch {
      failed.value = true;
      data.value = undefined;
    } finally {
      loading.value = false;
    }
  }
  onMounted(load);
  return {
    year,
    term,
    data,
    loading,
    failed,
    load,
    examId,
    selected,
    subjects,
  };
}
