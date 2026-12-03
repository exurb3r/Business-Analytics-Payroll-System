import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../../components/common/PageHeader/PageHeader.jsx';
import { useToast } from '../../../components/ui/Toast/Toast.jsx';
import { ROUTES } from '../../../config/routes.js';
import { employeeApi } from '../api/employee.api.js';
import { EmployeeForm } from '../components/EmployeeForm.jsx';

export function CreateEmployeePage() {
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  async function submit(payload) {
    setSaving(true);
    try {
      await employeeApi.create(payload);
      toast.success('Employee created.');
      navigate(ROUTES.admin.employees);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader
        title="New employee"
        description="Create the login and employee record together. The temporary password is shown once, here only."
      />
      <div className="card">
        <EmployeeForm
          mode="create"
          saving={saving}
          onSubmit={submit}
          onCancel={() => navigate(ROUTES.admin.employees)}
        />
      </div>
    </div>
  );
}
