import {MOCK_TESTS_ENABLED} from './featureFlags';
import type { AppRole } from '../types/common';
import type { NavigationItem } from '../types/navigation';

export const PUBLIC_PRACTICE_ITEMS: NavigationItem[] = [
  { label: 'Listening', to: '/practice/listening', icon: 'headphones' },
  { label: 'Reading', to: '/practice/reading', icon: 'book-open' },
  { label: 'Writing', to: '/practice/writing', icon: 'pen-line' },
  { label: 'Speaking', to: '/practice/speaking', icon: 'mic' },
  ...(MOCK_TESTS_ENABLED ? [{ label: 'Mock Tests', to: '/mocks', icon: 'layers' as const }] : []),
];

export const PUBLIC_COMMUNITY_ITEMS: NavigationItem[] = [
  { label: 'Forum', to: '/forum', icon: 'message-circle' },
];

export const PUBLIC_ABOUT_ITEMS: NavigationItem[] = [
  { label: 'About & volunteers', to: '/about', icon: 'sparkles' },
  { label: 'Contact & feedback', to: '/contact', icon: 'user' },
];

export const PUBLIC_HELP_ITEM: NavigationItem = { label: 'Help Center', to: '/help', icon: 'help-circle' };
export const PUBLIC_JOIN_ITEMS: NavigationItem[] = [
  { label: 'Log in', to: '/login' },
  { label: 'Join as a student', to: '/signup' },
  { label: 'Volunteer with us', to: '/apply' },
];

export const ROLE_BASE_PATH: Record<AppRole, string> = {
  student: '/workspace/student',
  teacher: '/workspace/teacher',
  admin: '/workspace/admin',
};

export const ROLE_NAVIGATION: Record<AppRole, NavigationItem[]> = {
  student: [
    { label: 'Home', to: ROLE_BASE_PATH.student, icon: 'home', end: true },
    { label: 'Forum', to: `${ROLE_BASE_PATH.student}/forum`, icon: 'message-circle' },
    { label: 'About', to: `${ROLE_BASE_PATH.student}/about`, icon: 'info' },
    { label: 'Contact', to: `${ROLE_BASE_PATH.student}/contact`, icon: 'mail' },
    { label: 'Notes', to: `${ROLE_BASE_PATH.student}/notes`, icon: 'book-marked' },
    { label: 'Notifications', to: `${ROLE_BASE_PATH.student}/notifications`, icon: 'bell' },
  ],
  teacher: [
    { label: 'Home', to: ROLE_BASE_PATH.teacher, icon: 'home', end: true },
    { label: 'Forum', to: `${ROLE_BASE_PATH.teacher}/forum`, icon: 'message-circle' },
    { label: 'Grading History', to: `${ROLE_BASE_PATH.teacher}/grading-history`, icon: 'clock' },
    { label: 'Notifications', to: `${ROLE_BASE_PATH.teacher}/notifications`, icon: 'bell' },
  ],
  admin: [
    { label: 'Home', to: ROLE_BASE_PATH.admin, icon: 'home', end: true },
    { label: 'Forum', to: `${ROLE_BASE_PATH.admin}/forum`, icon: 'message-circle' },
    { label: 'Users', to: `${ROLE_BASE_PATH.admin}/users`, icon: 'users' },
    { label: 'Teachers', to: `${ROLE_BASE_PATH.admin}/teachers`, icon: 'user' },
    { label: 'Moderation', to: `${ROLE_BASE_PATH.admin}/moderation`, icon: 'shield-check' },
    { label: 'Question Bank', to: `${ROLE_BASE_PATH.admin}/question-bank`, icon: 'database' },
    { label: 'Help Center', to: `${ROLE_BASE_PATH.admin}/help-management`, icon: 'help-circle' },
    { label: 'Notifications', to: `${ROLE_BASE_PATH.admin}/notifications`, icon: 'bell' },
  ],
};

export const ROLE_LABELS: Record<AppRole, string> = {
  student: 'Student',
  teacher: 'Teacher / Volunteer',
  admin: 'Administrator',
};

export const ROLE_NAMES: Record<AppRole, string> = {
  student: 'Hien Phuong',
  teacher: 'Phuong Hoang',
  admin: 'Admin',
};
