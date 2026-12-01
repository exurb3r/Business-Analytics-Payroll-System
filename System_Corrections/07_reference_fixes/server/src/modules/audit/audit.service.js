import { AuditLog } from './auditLog.model.js';

// Audit is append-only. Call this inside the same transaction as the mutation
// when the database supports transactions.
export async function writeAudit({
  actorId,
  action,
  entity,
  entityId = null,
  before = null,
  after = null,
  ip = '',
  requestId = '',
  session,
}) {
  const [entry] = await AuditLog.create(
    [
      {
        actorId,
        action,
        entity,
        entityId,
        before,
        after,
        ip,
        requestId,
      },
    ],
    session ? { session } : undefined
  );
  return entry;
}

// Salary and bank changes are sensitive. Application logs must not include
// amounts; this controlled audit record is readable by admins only.
export function salaryAuditPayload({ beforeMinor, afterMinor }) {
  return {
    before: { baseRateMinor: beforeMinor },
    after: { baseRateMinor: afterMinor },
  };
}
