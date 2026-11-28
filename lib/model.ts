export type Row = {
  id: string;
  name?: string;
  role?: string;
  login?: string;
  active?: boolean;
  must_change?: boolean;
  school_id?: string;
  year_id?: string;
  class_id?: string;
  student_id?: string;
  user_id?: string;
  archived?: boolean;
  full_name?: string;
  birthday?: string;
  note?: string;
  day?: string;
  category?: string;
  level?: string;
  result?: string;
  description?: string;
  published?: boolean;
  visible?: boolean;
  who?: string;
  entity?: string;
  target?: string;
  action?: string;
  at?: string;
};
export type Store = Record<string, Row[]>;
export const sections = {
  schools: "Maktablar",
  years: "O‘quv yillari",
  classes: "Sinflar",
  students: "O‘quvchilar",
  achievements: "Yutuqlar",
  accounts: "Foydalanuvchilar",
  audit: "Amallar tarixi",
};
export type Section = keyof typeof sections;
export const categories = ["Fan olimpiadasi", "Sport", "San’at", "Boshqa"];
export const levels = ["Maktab", "Tuman", "Viloyat", "Respublika", "Xalqaro"];
export const forbidden = "Sizga hali kirish huquqi berilmagan";
export const labels: Record<string, string> = {
  name: "Nomi",
  login: "Login",
  password: "Parol",
  school_id: "Maktab",
  year_id: "O‘quv yili",
  class_id: "Sinf",
  student_id: "O‘quvchi",
  full_name: "To‘liq F.I.Sh.",
  birthday: "Tug‘ilgan sana",
  note: "Ichki izoh",
  day: "Sana",
  category: "Toifa",
  level: "Daraja",
  result: "Natija",
  description: "Qisqa tavsif",
  visible: "Sertifikatni foydalanuvchilarga ko‘rsatish",
  file: "Sertifikat",
};
const months = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr",
];
const localDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Tashkent",
  day: "numeric",
  month: "numeric",
  year: "numeric",
});
export function formatDate(value?: string) {
  if (!value) return "—";
  const parts = Object.fromEntries(
    localDate
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return (
    Number(parts.day) + "-" + months[Number(parts.month) - 1] + " " + parts.year
  );
}
