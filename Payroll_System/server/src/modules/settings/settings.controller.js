import * as settingsService from './settings.service.js';
import { getHolidaysForYear } from './holiday.service.js';
import { validateSettingValue } from './settings.validation.js';
import { requestActor } from '../../middleware/authenticate.js';
import { todayKey } from '../../shared/utils/dates.js';
import { sendData } from '../../shared/http/respond.js';

export async function list(req, res) {
  const asOf = req.validated.query.asOf ?? todayKey();
  sendData(res, await settingsService.resolveSettings(asOf));
}

export async function getOne(req, res) {
  const asOf = req.validated.query.asOf ?? todayKey();
  sendData(
    res,
    await settingsService.getSetting(req.validated.params.key, asOf)
  );
}

export async function update(req, res) {
  const { key } = req.validated.params;
  const value = validateSettingValue(key, req.validated.body.value);
  const setting = await settingsService.updateSetting(
    key,
    value,
    req.validated.body.effectiveFrom,
    requestActor(req)
  );
  sendData(res, setting);
}

export async function holidays(req, res) {
  const year = req.validated.query.year;
  sendData(res, {
    year,
    holidays: await getHolidaysForYear(year),
  });
}
