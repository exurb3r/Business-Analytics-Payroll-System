import { employeeApi } from '../../employees/api/employee.api.js';

export const profileApi = {
  me() {
    return employeeApi.me();
  },
  updateContact(contact) {
    return employeeApi.updateMe({ contact });
  },
};
