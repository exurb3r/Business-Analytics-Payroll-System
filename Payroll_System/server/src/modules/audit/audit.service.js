import { AuditLog } from './auditLog.model.js';

// Audit is append-only. Call this inside the same transaction as the mutation
// when a transaction is available.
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
