export const housingLabels = { studio: '套房', apartment: '公寓', townhouse: '透天' } as const;
type HousingType = keyof typeof housingLabels;

export interface HomeSettings {
  housingType: HousingType;
  areaPing: number;
  hasBalconyOrYard: boolean;
  monthlyBudget: number;
  hasActivitySpace: boolean | null;
}

export type SettingsErrors = Partial<Record<keyof HomeSettings, string>>;
type SettingsInput = Record<keyof HomeSettings, string>;

export function parseHomeSettings(input: SettingsInput): { settings: HomeSettings } | { errors: SettingsErrors } {
  const { housingType, hasBalconyOrYard, hasActivitySpace } = input;
  const area = input.areaPing.trim();
  const budget = input.monthlyBudget.trim();
  const areaPing = /^\d+$/.test(area) ? Number(area) : NaN;
  const monthlyBudget = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(budget) ? Number(budget.replaceAll(',', '')) : NaN;
  const errors: SettingsErrors = {};

  if (!Object.hasOwn(housingLabels, housingType)) errors.housingType = '住宅類型必填';
  if (!area) errors.areaPing = '坪數必填';
  else if (!Number.isSafeInteger(areaPing) || areaPing < 1) errors.areaPing = '坪數格式錯誤';
  if (hasBalconyOrYard !== 'yes' && hasBalconyOrYard !== 'no') errors.hasBalconyOrYard = '陽台或庭院必填';
  if (!budget) errors.monthlyBudget = '預算必填';
  else if (!Number.isInteger(monthlyBudget) || monthlyBudget > 100000) errors.monthlyBudget = '預算格式錯誤';
  if (Object.keys(errors).length) return { errors };

  return { settings: {
    housingType: housingType as HousingType,
    areaPing,
    hasBalconyOrYard: hasBalconyOrYard === 'yes',
    monthlyBudget,
    hasActivitySpace: hasActivitySpace === '' ? null : hasActivitySpace === 'yes',
  } };
}
