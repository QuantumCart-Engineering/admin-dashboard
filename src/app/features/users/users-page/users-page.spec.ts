import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { UsersPage } from './users-page';

describe('UsersPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [provideHttpClient()],
    }).compileComponents();
  });

  it('derives the display name from editable identity fields', () => {
    const fixture = TestBed.createComponent(UsersPage);

    expect(
      fixture.componentInstance.fullName({
        id: 'u1',
        email: 'asha@example.com',
        phone: '9876543210',
        firstName: 'Asha',
        lastName: 'Rao',
        status: 'ACTIVE',
        role: 'CUSTOMER',
        emailVerified: true,
        phoneVerified: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).toBe('Asha Rao');
  });

  it('does not expose email or password in the edit form', () => {
    const fixture = TestBed.createComponent(UsersPage);
    const controls = fixture.componentInstance.form.controls as Record<string, unknown>;

    expect(controls['firstName']).toBeDefined();
    expect(controls['lastName']).toBeDefined();
    expect(controls['phone']).toBeDefined();
    expect(controls['status']).toBeDefined();
    expect(controls['email']).toBeUndefined();
    expect(controls['password']).toBeUndefined();
  });

  it('maps user statuses to display labels and tones', () => {
    const fixture = TestBed.createComponent(UsersPage);

    expect(fixture.componentInstance.statusLabel('ACTIVE')).toBe('Active');
    expect(fixture.componentInstance.statusLabel('BLOCKED')).toBe('Blocked');
    expect(fixture.componentInstance.statusTone('ACTIVE')).toBe('success');
    expect(fixture.componentInstance.statusTone('INACTIVE')).toBe('neutral');
    expect(fixture.componentInstance.statusTone('BLOCKED')).toBe('error');
  });
});
