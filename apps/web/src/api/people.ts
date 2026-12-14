import { apiClient } from "./client";
import type { Page } from "./management";

export type PersonRole = "teacher" | "student";
export type Person = {
  id: string;
  username: string;
  name: string | null;
  role: PersonRole;
  disabled: number;
  version: number;
  classId: number | null;
  className: string | null;
  teachingClassIds?: number[];
  roleIds?: string[];
};
export type Credentials = { username: string; password: string };
export type SchoolClass = {
  id: number;
  name: string;
  grade: string;
  studentCount: number;
  entryYear: number | null;
  classNumber: number | null;
  archivedYear: number | null;
  headTeacherId: string | null;
  headTeacherName: string | null;
};

type PersonInput = {
  name: string;
  classId?: number;
  teachingClassIds?: number[];
  roleIds?: string[];
};

type ClassInput = {
  entryYear: number;
  classNumber: number;
  headTeacherId: string | null;
};

export async function getPeople(params: Record<string, unknown>) {
  return (await apiClient.post<Page<Person>>("/users/page", params)).data;
}

export async function getPerson(id: string) {
  return (
    await apiClient.get<{ person: Person }>("/users/" + encodeURIComponent(id))
  ).data.person;
}

export async function createPerson(
  input: PersonInput & { username: string; role: PersonRole },
) {
  return (await apiClient.post<Credentials>("/users", input)).data;
}

export const updatePerson = (
  id: string,
  input: PersonInput & { disabled: boolean; version: number },
) => apiClient.put("/users/" + encodeURIComponent(id), input);

export async function resetPersonPassword(id: string) {
  return (
    await apiClient.post<Credentials>(
      "/users/" + encodeURIComponent(id) + "/reset-password",
      {},
    )
  ).data;
}

export async function getClasses() {
  return (
    await apiClient.get<{ academicYear: number; items: SchoolClass[] }>(
      "/classes",
    )
  ).data;
}

export async function getTeacherOptions() {
  return (
    await apiClient.get<{
      items: {
        id: string;
        name: string;
        username: string;
        classId: number | null;
      }[];
    }>("/classes/teacher-options")
  ).data.items;
}

export async function getCustomRoleOptions() {
  return (
    await apiClient.get<{ items: { id: string; name: string }[] }>(
      "/users/role-options",
    )
  ).data.items;
}

export const createClass = (input: ClassInput) =>
  apiClient.post("/classes", input);
export const updateClass = (id: number, input: ClassInput) =>
  apiClient.put("/classes/" + id, input);
export const updateSchoolYear = (academicYear: number, previousYear: number) =>
  apiClient.put("/classes/school-year", { academicYear, previousYear });
export const archiveClasses = (year: number, classIds: number[]) =>
  apiClient.post("/classes/archive-batch", { year, classIds });
export const archiveClass = (id: number) =>
  apiClient.post("/classes/" + id + "/archive", {});

export async function getClassStudents() {
  return (
    await apiClient.get<{
      items: { id: string; name: string; className: string }[];
    }>("/class-students")
  ).data.items;
}

export const updateClassStudent = (id: string, name: string) =>
  apiClient.put("/class-students/" + encodeURIComponent(id), { name });
