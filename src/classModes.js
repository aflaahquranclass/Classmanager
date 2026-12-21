// The Quran class runs in two parts, online and physical, with their money
// kept apart (the physical class is a partnership). Every class, website
// class time, registration, income, expense and salary adjustment has a
// `mode`; a student belongs to the part of their class, and a student with no
// class counts as online. Database: 20261223_online_physical_classes.sql.

export const CLASS_MODES = [
  { key: "online", en: "Online", dv: "އޮންލައިން ކުލާސް", color: "#0D4F85", bg: "#E4EFFA" },
  { key: "physical", en: "Physical", dv: "ފިޒިކަލް ކުލާސް", color: "#8A4B0F", bg: "#FCEEDC" },
];
export const DEFAULT_MODE = "online";
export const modeOf = (key) => CLASS_MODES.find((m) => m.key === key) || CLASS_MODES[0];
export const normalMode = (key) => (CLASS_MODES.some((m) => m.key === key) ? key : DEFAULT_MODE);

// The part a student belongs to: their class's, else (removed students) the
// part kept with their payment, else online.
export function studentMode(student, classById) {
  const cls = student?.classId ? classById.get(student.classId) : null;
  return normalMode(cls?.mode || student?.classMode);
}
