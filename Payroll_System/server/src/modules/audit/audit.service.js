import { AuditLog } from './auditLog.model.js';
import { buildMeta, parsePagination } from '../../shared/utils/pagination.js';
import { utcMidnight } from '../../shared/utils/dates.js';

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

export async function listAuditLogs(query) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};
  if (query.actorId) filter.actorId = query.actorId;
  if (query.action) filter.action = query.action;
  if (query.entity) filter.entity = query.entity;

  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = utcMidnight(query.from);
    if (query.to) {
      const end = utcMidnight(query.to);
      end.setUTCDate(end.getUTCDate() + 1);
      filter.createdAt.$lt = end;
    }
  }

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    items: items.map((row) => ({
      id: String(row._id),
      actor: {
        id: String(row.actorId?._id ?? row.actorId),
        email: row.actorId?.email ?? null,
      },
      action: row.action,
      entity: row.entity,
      entityId: row.entityId ? String(row.entityId) : null,
      before: row.before ?? null,
      after: row.after ?? null,
      ip: row.ip ?? '',
      requestId: row.requestId ?? '',
      createdAt: row.createdAt,
    })),
    meta: buildMeta(total, page, limit),
  };
}
