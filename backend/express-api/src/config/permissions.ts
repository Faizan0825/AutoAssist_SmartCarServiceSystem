import { AdminRole } from '../models/user.model.js';

export const PERMISSIONS = [
  'overview.read',
  'customers.read',
  'customers.manage',
  'mechanics.read',
  'mechanics.verify',
  'requests.read',
  'requests.manage',
  'finance.read',
  'finance.manage',
  'tickets.read',
  'tickets.manage',
  'reviews.manage',
  'catalog.manage',
  'settings.manage',
  'staff.manage',
  'audit.read',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<AdminRole, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  OPERATIONS: [
    'overview.read', 'customers.read', 'customers.manage', 'mechanics.read',
    'requests.read', 'requests.manage', 'tickets.read', 'reviews.manage', 'catalog.manage',
  ],
  VERIFICATION: ['overview.read', 'mechanics.read', 'mechanics.verify'],
  FINANCE: ['overview.read', 'requests.read', 'finance.read', 'finance.manage'],
  SUPPORT: [
    'overview.read', 'customers.read', 'mechanics.read', 'requests.read',
    'tickets.read', 'tickets.manage', 'reviews.manage',
  ],
  ANALYST: ['overview.read', 'customers.read', 'mechanics.read', 'requests.read', 'finance.read', 'tickets.read'],
};

export const hasPermission = (role: AdminRole | undefined, permission: Permission): boolean =>
  !!role && ROLE_PERMISSIONS[role].includes(permission);
