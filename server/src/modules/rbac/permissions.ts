export interface PermissionDefinition {
  key: string;
  group: string;
  description: string;
}

export const PERMISSIONS: PermissionDefinition[] = [
  { key: 'dashboard.view', group: 'Dashboard', description: 'View admin dashboard overview' },
  { key: 'rooms.view', group: 'Rooms', description: 'View rooms, room types and amenities' },
  { key: 'rooms.create', group: 'Rooms', description: 'Create rooms, room types and amenities' },
  { key: 'rooms.update', group: 'Rooms', description: 'Update rooms, room types, pricing and images' },
  { key: 'rooms.delete', group: 'Rooms', description: 'Archive rooms and room types' },
  { key: 'bookings.view', group: 'Bookings', description: 'View and search bookings' },
  { key: 'bookings.create', group: 'Bookings', description: 'Create bookings on behalf of customers' },
  { key: 'bookings.update', group: 'Bookings', description: 'Confirm bookings and manage check-in / check-out' },
  { key: 'bookings.cancel', group: 'Bookings', description: 'Cancel bookings and mark no-shows' },
  { key: 'payments.view', group: 'Payments', description: 'View payment records and transaction history' },
  { key: 'payments.manage', group: 'Payments', description: 'Record payments and process refunds' },
  { key: 'customers.view', group: 'Customers', description: 'View customer directory and history' },
  { key: 'staff.view', group: 'Staff', description: 'View staff accounts' },
  { key: 'staff.create', group: 'Staff', description: 'Create staff accounts' },
  { key: 'staff.update', group: 'Staff', description: 'Edit staff accounts, roles and permissions' },
  { key: 'staff.disable', group: 'Staff', description: 'Activate, deactivate, delete staff and revoke access' },
  { key: 'roles.manage', group: 'Access Control', description: 'Create, edit and delete roles and role permissions' },
  { key: 'permissions.manage', group: 'Access Control', description: 'Assign individual permission overrides to staff' },
  { key: 'reports.view', group: 'Reports', description: 'View revenue, booking and occupancy reports' },
  { key: 'settings.manage', group: 'Settings', description: 'Manage hotel settings and branding' },
  { key: 'audit_logs.view', group: 'Audit', description: 'View admin activity audit logs' },
];

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  OWNER: [...PERMISSION_KEYS],
  MANAGER: [
    'dashboard.view',
    'rooms.view',
    'rooms.create',
    'rooms.update',
    'rooms.delete',
    'bookings.view',
    'bookings.create',
    'bookings.update',
    'bookings.cancel',
    'payments.view',
    'payments.manage',
    'customers.view',
    'staff.view',
    'reports.view',
    'audit_logs.view',
  ],
  RECEPTIONIST: [
    'dashboard.view',
    'rooms.view',
    'bookings.view',
    'bookings.create',
    'bookings.update',
    'bookings.cancel',
    'payments.view',
    'payments.manage',
    'customers.view',
  ],
  ACCOUNTANT: ['dashboard.view', 'bookings.view', 'payments.view', 'payments.manage', 'customers.view', 'reports.view'],
};

export const DEFAULT_ROLE_DESCRIPTIONS: Record<string, string> = {
  OWNER: 'Hotel owner / super admin with full access. Protected from deletion or downgrade.',
  MANAGER: 'Oversees daily hotel operations, rooms, bookings, payments and reporting.',
  RECEPTIONIST: 'Front desk operations: bookings, check-in/out and payment collection.',
  ACCOUNTANT: 'Financial oversight: payments, refunds and reports.',
};
