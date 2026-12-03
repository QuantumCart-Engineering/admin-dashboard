export type AdminUserStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED';

export interface AdminUser {
  id: string;
  email: string;
  phone: string | null;
  firstName: string;
  lastName: string;
  status: AdminUserStatus;
  role: 'CUSTOMER' | 'ADMIN';
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserPage {
  data: AdminUser[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}

export interface AdminUserQuery {
  search?: string;
  status?: AdminUserStatus;
  page: number;
  limit: number;
}

export interface UpdateAdminUserPayload {
  firstName: string;
  lastName: string;
  phone: string | null;
  status?: AdminUserStatus;
}
