import type { ObjectiveSkill } from '../services/domain/objectivePractice';

export function studentPracticePath(skill: ObjectiveSkill) {
  return `/workspace/student/practice/${skill.toLowerCase()}`;
}
export function apiAttemptLocation(skill: ObjectiveSkill, id: string) {
  return { pathname: studentPracticePath(skill), search: `?${new URLSearchParams({ attempt: id })}` };
}
