import { Settings } from './settings.model.js';
import {
  DEFAULT_SETTING_KEYS,
} from './settings.seed.js';
import { writeAudit } from '../audit/audit.service.js';
import { assertPeriodEditable } from '../payroll/payroll.lock.js';
import { AUDIT_ACTIONS } from '../../shared/constants/auditActions.js';
import { AppError, conflict } from '../../shared/errors/AppError.js';
import {
  assertDateKey,
  dateKeyOf,
  todayKey,
  utcMidnight,
} from '../../shared/utils/dates.js';

const REQUIRED_KEYS = Object.freeze([...DEFAULT_SETTING_KEYS]);

export async function resolveSettings(dateKey = todayKey()) {
  assertDateKey(dateKey);
  const asOf = utcMidnight(dateKey);

  const rows = await Settings.find({
    effectiveFrom: { $lte: asOf },
    $or: [{ effectiveTo: null }, { effectiveTo: { $gte: asOf } }],
  })
    .sort({ effectiveFrom: -1 })
    .lean();

  const latest = new Map();
  for (const row of rows) {
    if (!latest.has(row.key)) latest.set(row.key, row);
  }

  const missing = REQUIRED_KEYS.filter((key) => !latest.has(key));
  if (missing.length > 0) {
    throw new AppError(
      500,
      'SETTINGS_MISSING',
      `Missing required settings: ${missing.join(', ')}`
    );
  }

  const values = {};
  const versions = {};
  for (const key of REQUIRED_KEYS) {
    const row = latest.get(key);
    values[key] = row.value;
    versions[key] = row.version;
  }

  return { values, versions };
}

function historyDto(row) {
  return {
    id: String(row._id),
    key: row.key,
    value: row.value,
    effectiveFrom: dateKeyOf(row.effectiveFrom),
    effectiveTo: row.effectiveTo ? dateKeyOf(row.effectiveTo) : null,
    version: row.version,
    updatedBy: row.updatedBy ? String(row.updatedBy) : null,
    createdAt: row.createdAt ?? null,
  };
}

export async function getSetting(key, dateKey = todayKey()) {
  assertDateKey(dateKey);
  const asOf = utcMidnight(dateKey);

  const history = await Settings.find({ key }).sort({ effectiveFrom: -1 }).lean();
  if (history.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Setting not found');
  }

  const active = history.find(
    (row) =>
      row.effectiveFrom <= asOf &&
      (row.effectiveTo === null || row.effectiveTo >= asOf)
  );

  return {
    key,
    value: active?.value ?? null,
    version: active?.version ?? null,
    effectiveFrom: active ? dateKeyOf(active.effectiveFrom) : null,
    effectiveTo: active?.effectiveTo ? dateKeyOf(active.effectiveTo) : null,
    history: history.map(historyDto),
  };
}

function isOverlapError(error) {
  return /overlap/i.test(error?.message ?? '');
}

export async function updateSetting(key, value, effectiveFrom, actor) {
  assertDateKey(effectiveFrom);
  const from = utcMidnight(effectiveFrom);
  await assertPeriodEditable(effectiveFrom);

  const open = await Settings.findOne({ key, effectiveTo: null }).sort({
    effectiveFrom: -1,
  });

  if (open && from < open.effectiveFrom) {
    throw conflict(
      'INVALID_STATE',
      'Settings cannot be backdated before the current open window'
    );
  }

  const beforeVersion = open?.version ?? 0;
  let setting;

  try {
    if (open && from.getTime() === open.effectiveFrom.getTime()) {
      open.value = value;
      open.version += 1;
      open.updatedBy = actor.actorId;
      await open.save();
      setting = open;
    } else {
      if (open) {
        open.effectiveTo = new Date(from.getTime() - 86400000);
        await open.save();
      }

      setting = await Settings.create({
        key,
        value,
        effectiveFrom: from,
        effectiveTo: null,
        version: (open?.version ?? 0) + 1,
        updatedBy: actor.actorId,
      });
    }
  } catch (error) {
    if (isOverlapError(error)) {
      throw conflict(
        'INVALID_STATE',
        'This effective date overlaps an existing settings window'
      );
    }
    throw error;
  }

  await writeAudit({
    actorId: actor.actorId,
    ip: actor.ip ?? '',
    requestId: actor.requestId ?? '',
    action: AUDIT_ACTIONS.SETTINGS_UPDATE,
    entity: 'settings',
    entityId: setting._id,
    before: { key, version: beforeVersion },
    after: {
      key,
      version: setting.version,
      effectiveFrom,
    },
  });

  return {
    key,
    value: setting.value,
    version: setting.version,
    effectiveFrom: dateKeyOf(setting.effectiveFrom),
    effectiveTo: setting.effectiveTo ? dateKeyOf(setting.effectiveTo) : null,
  };
}
