import { beforeAll, describe, expect, it } from 'vitest';
import { ACCOUNTS, app, bearer, loginAs, request, uniq, type Session } from '../helpers';

describe('admin RBAC & dynamic roles', () => {
  let owner: Session;

  beforeAll(async () => {
    owner = await loginAs(ACCOUNTS.owner.email, ACCOUNTS.owner.password);
  });

  it('enforces default role permissions across admin modules', async () => {
    const reception = await loginAs(ACCOUNTS.reception.email, ACCOUNTS.reception.password);
    const accounts = await loginAs(ACCOUNTS.accounts.email, ACCOUNTS.accounts.password);

    expect((await request(app).get('/api/v1/admin/bookings').set(bearer(reception.token))).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/dashboard').set(bearer(reception.token))).status).toBe(200);
    expect((await request(app).post('/api/v1/admin/room-types').set(bearer(reception.token)).send({})).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/staff').set(bearer(reception.token))).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/roles').set(bearer(reception.token))).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/audit-logs').set(bearer(reception.token))).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/reports/revenue').set(bearer(reception.token))).status).toBe(403);
    expect((await request(app).patch('/api/v1/admin/settings').set(bearer(reception.token)).send({ name: 'Nope' })).status).toBe(403);

    expect((await request(app).get('/api/v1/admin/reports/revenue').set(bearer(accounts.token))).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/audit-logs').set(bearer(accounts.token))).status).toBe(403);

    expect((await request(app).get('/api/v1/admin/audit-logs').set(bearer(owner.token))).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/permissions').set(bearer(owner.token))).body.data).toHaveLength(21);
  });

  it('creates a custom role and staff account, and applies role + override changes on the next request', async () => {
    const roleName = `Front Desk ${uniq()}`;
    const roleRes = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(owner.token))
      .send({ name: roleName, description: 'Limited front desk role', permissionKeys: ['dashboard.view', 'bookings.view', 'rooms.view'] });
    expect(roleRes.status).toBe(201);
    const role = roleRes.body.data;
    expect(role.name).toBe(roleName.toUpperCase().replace(/\s+/g, '_'));
    expect(role.isCustom).toBe(true);
    expect([...role.permissionKeys].sort()).toEqual(['bookings.view', 'dashboard.view', 'rooms.view']);

    const duplicate = await request(app).post('/api/v1/admin/roles').set(bearer(owner.token)).send({ name: roleName });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ROLE_NAME_TAKEN');

    const email = `staff.${uniq()}@luxestay.test`;
    const password = 'TempPass@12345';
    const staffRes = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'Front', lastName: 'Desk', email, jobTitle: 'Front Desk Agent', password, roleIds: [role.id] });
    expect(staffRes.status).toBe(201);
    const staff = staffRes.body.data.staff;
    expect(staffRes.body.data.temporaryPassword).toBeUndefined();
    expect(staff.roles.map((r: { name: string }) => r.name)).toContain(role.name);
    expect(staff.effectivePermissions).toEqual(['bookings.view', 'dashboard.view', 'rooms.view']);

    const agent = await loginAs(email, password);
    expect((await request(app).get('/api/v1/admin/bookings').set(bearer(agent.token))).status).toBe(200);
    expect((await request(app).post('/api/v1/admin/room-types').set(bearer(agent.token)).send({})).status).toBe(403);
    expect((await request(app).get('/api/v1/admin/staff').set(bearer(agent.token))).status).toBe(403);

    const updatedPerms = await request(app)
      .put(`/api/v1/admin/roles/${role.id}/permissions`)
      .set(bearer(owner.token))
      .send({ permissionKeys: ['dashboard.view', 'bookings.view', 'customers.view'] });
    expect(updatedPerms.status).toBe(200);
    const meAfterRoleChange = await request(app).get('/api/v1/auth/me').set(bearer(agent.token));
    expect([...meAfterRoleChange.body.data.permissions].sort()).toEqual(['bookings.view', 'customers.view', 'dashboard.view']);
    expect((await request(app).get('/api/v1/admin/customers').set(bearer(agent.token))).status).toBe(200);

    const overridden = await request(app)
      .put(`/api/v1/admin/staff/${staff.id}/permissions`)
      .set(bearer(owner.token))
      .send({
        overrides: [
          { permissionKey: 'rooms.create', effect: 'GRANT' },
          { permissionKey: 'bookings.view', effect: 'DENY' },
        ],
      });
    expect(overridden.status).toBe(200);
    expect(overridden.body.data.effectivePermissions).toContain('rooms.create');
    expect(overridden.body.data.effectivePermissions).not.toContain('bookings.view');

    const meAfterOverride = await request(app).get('/api/v1/auth/me').set(bearer(agent.token));
    expect(meAfterOverride.body.data.permissions).toContain('rooms.create');
    expect(meAfterOverride.body.data.permissions).not.toContain('bookings.view');
    expect((await request(app).get('/api/v1/admin/bookings').set(bearer(agent.token))).status).toBe(403);

    const createType = await request(app)
      .post('/api/v1/admin/room-types')
      .set(bearer(agent.token))
      .send({
        name: `Agent Suite ${uniq()}`,
        descriptionEn: 'Created by staff who received rooms.create through an individual override.',
        basePrice: 210,
        maxGuests: 2,
        bedType: 'Queen',
      });
    expect(createType.status).toBe(201);
  });

  it('protects the OWNER role and account from downgrade or deletion', async () => {
    const roles = (await request(app).get('/api/v1/admin/roles').set(bearer(owner.token))).body.data;
    const ownerRole = roles.find((r: { name: string }) => r.name === 'OWNER');
    const managerRole = roles.find((r: { name: string }) => r.name === 'MANAGER');
    expect(ownerRole.isProtected).toBe(true);
    expect(ownerRole.permissionKeys).toHaveLength(21);
    expect(managerRole.isSystem).toBe(true);

    expect((await request(app).delete(`/api/v1/admin/roles/${ownerRole.id}`).set(bearer(owner.token))).status).toBe(403);
    expect(
      (await request(app).patch(`/api/v1/admin/roles/${ownerRole.id}`).set(bearer(owner.token)).send({ description: 'Changed' })).status,
    ).toBe(403);
    expect(
      (await request(app).put(`/api/v1/admin/roles/${ownerRole.id}/permissions`).set(bearer(owner.token)).send({ permissionKeys: ['bookings.view'] }))
        .status,
    ).toBe(403);

    const deleteManager = await request(app).delete(`/api/v1/admin/roles/${managerRole.id}`).set(bearer(owner.token));
    expect(deleteManager.status).toBe(403);
    expect(deleteManager.body.error.code).toBe('SYSTEM_ROLE_UNDELETABLE');

    const staffList = (await request(app).get('/api/v1/admin/staff').query({ search: 'owner@luxestay.com' }).set(bearer(owner.token))).body.data;
    const ownerRow = staffList[0];
    expect(ownerRow.isOwner).toBe(true);

    const removeOwnerRole = await request(app)
      .patch(`/api/v1/admin/staff/${ownerRow.id}`)
      .set(bearer(owner.token))
      .send({ roleIds: [managerRole.id] });
    expect(removeOwnerRole.status).toBe(403);
    expect(removeOwnerRole.body.error.code).toBe('OWNER_ROLE_REQUIRED');

    expect((await request(app).patch(`/api/v1/admin/staff/${ownerRow.id}/status`).set(bearer(owner.token)).send({ isActive: false })).status).toBe(403);
    expect((await request(app).delete(`/api/v1/admin/staff/${ownerRow.id}`).set(bearer(owner.token))).status).toBe(403);
  });

  it('blocks privilege escalation and owner tampering by non-owner staff', async () => {
    const role = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(owner.token))
      .send({ name: `Team Lead ${uniq()}`, permissionKeys: ['staff.view', 'staff.update', 'roles.manage', 'permissions.manage', 'bookings.view'] });
    expect(role.status).toBe(201);

    const email = `lead.${uniq()}@luxestay.test`;
    const password = 'LeadPass@12345';
    const staffRes = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'Team', lastName: 'Lead', email, password, roleIds: [role.body.data.id] });
    expect(staffRes.status).toBe(201);
    const lead = await loginAs(email, password);

    const escalateCreate = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(lead.token))
      .send({ name: `Overlord ${uniq()}`, permissionKeys: ['bookings.view', 'settings.manage'] });
    expect(escalateCreate.status).toBe(403);
    expect(escalateCreate.body.error.code).toBe('PRIVILEGE_ESCALATION');

    const allowedRole = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(lead.token))
      .send({ name: `Sub Team ${uniq()}`, permissionKeys: ['bookings.view'] });
    expect(allowedRole.status).toBe(201);

    const widen = await request(app)
      .put(`/api/v1/admin/roles/${allowedRole.body.data.id}/permissions`)
      .set(bearer(lead.token))
      .send({ permissionKeys: ['bookings.view', 'settings.manage'] });
    expect(widen.status).toBe(403);
    expect(widen.body.error.code).toBe('PRIVILEGE_ESCALATION');

    const allRoles = (await request(app).get('/api/v1/admin/roles').set(bearer(owner.token))).body.data;
    const receptionRole = allRoles.find((r: { name: string }) => r.name === 'RECEPTIONIST');
    const ownerRole = allRoles.find((r: { name: string }) => r.name === 'OWNER');

    const targetEmail = `target.${uniq()}@luxestay.test`;
    const target = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'Target', lastName: 'Staff', email: targetEmail, password, roleIds: [receptionRole.id] });
    expect(target.status).toBe(201);
    const targetId = target.body.data.staff.id;

    const overrideEscalate = await request(app)
      .put(`/api/v1/admin/staff/${targetId}/permissions`)
      .set(bearer(lead.token))
      .send({ overrides: [{ permissionKey: 'settings.manage', effect: 'GRANT' }] });
    expect(overrideEscalate.status).toBe(403);
    expect(overrideEscalate.body.error.code).toBe('PRIVILEGE_ESCALATION');

    const assignOwner = await request(app)
      .patch(`/api/v1/admin/staff/${targetId}`)
      .set(bearer(lead.token))
      .send({ roleIds: [ownerRole.id] });
    expect(assignOwner.status).toBe(403);
    expect(assignOwner.body.error.code).toBe('OWNER_ROLE_ASSIGNMENT');

    const ownerRow = (await request(app).get('/api/v1/admin/staff').query({ search: 'owner@luxestay.com' }).set(bearer(lead.token))).body.data[0];
    const modifyOwner = await request(app)
      .patch(`/api/v1/admin/staff/${ownerRow.id}`)
      .set(bearer(lead.token))
      .send({ firstName: 'Changed' });
    expect(modifyOwner.status).toBe(403);
    expect(modifyOwner.body.error.code).toBe('OWNER_PROTECTED');

    // Lead does not hold staff.disable, so disabling/deleting is rejected at the permission layer.
    expect((await request(app).patch(`/api/v1/admin/staff/${ownerRow.id}/status`).set(bearer(lead.token)).send({ isActive: false })).status).toBe(403);
    expect((await request(app).delete(`/api/v1/admin/staff/${ownerRow.id}`).set(bearer(lead.token))).status).toBe(403);
  });

  it('handles staff password reset, deactivation, session revocation, deletion and custom role removal', async () => {
    const role = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(owner.token))
      .send({ name: `Temp Role ${uniq()}`, permissionKeys: ['bookings.view'] });
    expect(role.status).toBe(201);

    const email = `temp.${uniq()}@luxestay.test`;
    const password = 'TempUser@12345';
    const create = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'Temp', lastName: 'User', email, password, roleIds: [role.body.data.id] });
    expect(create.status).toBe(201);
    const staff = create.body.data.staff;

    const session = await loginAs(email, password);

    const reset = await request(app).post(`/api/v1/admin/staff/${staff.id}/reset-password`).set(bearer(owner.token)).send({});
    expect(reset.status).toBe(200);
    expect(reset.body.data.temporaryPassword).toHaveLength(16);
    expect(reset.body.data.sessionsRevoked).toBeGreaterThanOrEqual(1);

    // Existing access + refresh tokens are invalidated immediately.
    const staleMe = await request(app).get('/api/v1/auth/me').set(bearer(session.token));
    expect(staleMe.status).toBe(401);
    expect(staleMe.body.error.code).toBe('SESSION_REVOKED');
    const oldPassword = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(oldPassword.status).toBe(401);

    const tempSession = await loginAs(email, reset.body.data.temporaryPassword);

    const deactivate = await request(app).patch(`/api/v1/admin/staff/${staff.id}/status`).set(bearer(owner.token)).send({ isActive: false });
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.data.isActive).toBe(false);
    expect((await request(app).get('/api/v1/auth/me').set(bearer(tempSession.token))).status).toBe(401);
    const disabledLogin = await request(app).post('/api/v1/auth/login').send({ email, password: reset.body.data.temporaryPassword });
    expect(disabledLogin.status).toBe(403);
    expect(disabledLogin.body.error.code).toBe('ACCOUNT_DISABLED');

    const reactivate = await request(app).patch(`/api/v1/admin/staff/${staff.id}/status`).set(bearer(owner.token)).send({ isActive: true });
    expect(reactivate.status).toBe(200);
    await loginAs(email, reset.body.data.temporaryPassword);

    const revoke = await request(app).post(`/api/v1/admin/staff/${staff.id}/revoke-sessions`).set(bearer(owner.token)).send({});
    expect(revoke.status).toBe(200);
    expect(revoke.body.data.sessionsRevoked).toBeGreaterThanOrEqual(1);

    const delRole = await request(app).delete(`/api/v1/admin/roles/${role.body.data.id}`).set(bearer(owner.token));
    expect(delRole.status).toBe(200);
    expect(delRole.body.data).toMatchObject({ deleted: true, unassignedUsers: 1 });

    const afterRoleDelete = (await request(app).get(`/api/v1/admin/staff/${staff.id}`).set(bearer(owner.token))).body.data;
    expect(afterRoleDelete.roles).toHaveLength(0);
    expect(afterRoleDelete.effectivePermissions).toEqual([]);

    // The deleted custom role's name can be reused.
    const reuseName = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(owner.token))
      .send({ name: role.body.data.name, permissionKeys: ['bookings.view'] });
    expect(reuseName.status).toBe(201);

    const delStaff = await request(app).delete(`/api/v1/admin/staff/${staff.id}`).set(bearer(owner.token));
    expect(delStaff.status).toBe(200);
    expect((await request(app).get(`/api/v1/admin/staff/${staff.id}`).set(bearer(owner.token))).status).toBe(404);
    const relogin = await request(app).post('/api/v1/auth/login').send({ email, password: reset.body.data.temporaryPassword });
    expect(relogin.status).toBe(403);
  });

  it('validates role, staff and override payloads', async () => {
    const badRole = await request(app).post('/api/v1/admin/roles').set(bearer(owner.token)).send({ name: '1nvalid' });
    expect(badRole.status).toBe(422);

    const unknownPermission = await request(app)
      .post('/api/v1/admin/roles')
      .set(bearer(owner.token))
      .send({ name: `Weird ${uniq()}`, permissionKeys: ['does.not.exist'] });
    expect(unknownPermission.status).toBe(400);
    expect(unknownPermission.body.error.code).toBe('UNKNOWN_PERMISSION');

    const unknownRole = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'No', lastName: 'Role', email: `norole.${uniq()}@luxestay.test`, roleIds: ['missing-role-id'] });
    expect(unknownRole.status).toBe(400);
    expect(unknownRole.body.error.code).toBe('UNKNOWN_ROLE');

    const noRoles = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'No', lastName: 'Role', email: `noroles.${uniq()}@luxestay.test`, roleIds: [] });
    expect(noRoles.status).toBe(422);

    const duplicateEmail = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'Dup', lastName: 'Owner', email: ACCOUNTS.owner.email, roleIds: [] });
    expect(duplicateEmail.status).toBe(422);

    const roles = (await request(app).get('/api/v1/admin/roles').set(bearer(owner.token))).body.data;
    const receptionRole = roles.find((r: { name: string }) => r.name === 'RECEPTIONIST');
    const emailTaken = await request(app)
      .post('/api/v1/admin/staff')
      .set(bearer(owner.token))
      .send({ firstName: 'Dup', lastName: 'Owner', email: ACCOUNTS.owner.email, roleIds: [receptionRole.id] });
    expect(emailTaken.status).toBe(409);
    expect(emailTaken.body.error.code).toBe('EMAIL_TAKEN');
  });
});
