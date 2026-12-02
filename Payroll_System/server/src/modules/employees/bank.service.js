import { AppError } from '../../shared/errors/AppError.js';
import { decryptString, encryptString, maskLast4 } from '../../shared/utils/crypto.js';

export function encryptBankUpdate(input = {}, existing = {}) {
  const bankName =
    input.bankName !== undefined ? String(input.bankName).trim() : existing.bankName ?? '';
  const accountName =
    input.accountName !== undefined
      ? String(input.accountName).trim()
      : existing.accountName ?? '';
  const accountNumber =
    input.accountNumber !== undefined ? String(input.accountNumber).trim() : '';
  const accountNumberEncrypted = accountNumber
    ? encryptString(accountNumber)
    : existing.accountNumberEncrypted ?? '';

  return { bankName, accountName, accountNumberEncrypted };
}

export function hasBankDetails(bank) {
  return Boolean(bank && (bank.bankName || bank.accountName || bank.accountNumberEncrypted));
}

export function decryptBankDetails(employee) {
  const bank = employee.bank ?? {};
  let accountNumber = '';

  if (bank.accountNumberEncrypted) {
    try {
      accountNumber = decryptString(bank.accountNumberEncrypted);
    } catch {
      throw new AppError(500, 'BANK_DECRYPT_FAILED', 'Bank details could not be decrypted');
    }
  }

  return {
    bankName: bank.bankName ?? '',
    accountName: bank.accountName ?? '',
    accountNumber,
  };
}

export function maskAccountNumber(accountNumber) {
  return maskLast4(accountNumber);
}
