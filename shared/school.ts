export const schoolYears = 3;
export const minSchoolYear = 1900;
export const maxSchoolYear = 9998;

const gradeNames = ["七年级", "八年级", "九年级"];

export function classLabel(
  name: string,
  entryYear: number | null,
  classNumber: number | null,
  year: number,
) {
  if (entryYear === null || classNumber === null) return name;
  const years = year - entryYear;
  return years < 0 || years >= schoolYears
    ? entryYear + "级" + classNumber + "班"
    : gradeNames[years] + classNumber + "班";
}

export function gradeLabel(
  entryYear: number | null,
  year: number,
  archivedYear: number | null,
) {
  if (archivedYear !== null) return "已归档";
  if (entryYear === null) return "待补全年级";
  const years = year - entryYear;
  if (years < 0) return "待入学";
  return gradeNames[years] ?? "待归档";
}
