/**
 * Tiny rule-based validator (no external dep).
 *
 * Usage:
 *   const {errors, isValid} = validate(req.body, {
 *     name:   {required: true, type: 'name'},
 *     age:    {required: true, type: 'age'},
 *     mobile: {required: true, type: 'mobile'},
 *   });
 *
 * Returned errors are i18n-style keys (ERR_*) so the React Native
 * client can localize them.
 */

'use strict';

const RegexType = {
  // Hindi (Devanagari) + English letters, 2-60 chars.
  NAME:       /^[A-Za-z\u0900-\u097F\s.'-]{2,60}$/,
  AGE:        /^(?:[1-9]|[1-9][0-9]|1[01][0-9]|120)$/,
  SAMAGRA_ID: /^[0-9]{9}$/,
  MOBILE:     /^[6-9][0-9]{9}$/,
  CLAIM_ID:   /^[A-Za-z0-9-]{4,20}$/,
  TEXT:       /^[A-Za-z0-9\u0900-\u097F\s.,/\-()]{1,200}$/,
  PASSWORD:   /^.{6,}$/,
  USERNAME:   /^[A-Za-z0-9._-]{4,30}$/,
  NUMBER:     /^[0-9]+$/,
  DATE:       /^\d{4}-\d{2}-\d{2}(?:T.*)?$/,
};

const ERROR_BY_TYPE = {
  name:       'ERR_INVALID_NAME',
  age:        'ERR_INVALID_AGE',
  samagra_id: 'ERR_INVALID_SAMAGRA',
  mobile:     'ERR_INVALID_MOBILE',
  claim_id:   'ERR_INVALID_CLAIM',
  text:       'ERR_INVALID_TEXT',
  password:   'ERR_INVALID_PASSWORD',
  username:   'ERR_INVALID_USERNAME',
  number:     'ERR_INVALID_NUMBER',
  date:       'ERR_INVALID_DATE',
};

const REGEX_BY_TYPE = {
  name:       RegexType.NAME,
  age:        RegexType.AGE,
  samagra_id: RegexType.SAMAGRA_ID,
  mobile:     RegexType.MOBILE,
  claim_id:   RegexType.CLAIM_ID,
  text:       RegexType.TEXT,
  password:   RegexType.PASSWORD,
  username:   RegexType.USERNAME,
  number:     RegexType.NUMBER,
  date:       RegexType.DATE,
};

const isEmpty = v =>
  v === undefined ||
  v === null ||
  (typeof v === 'string' && v.trim() === '');

const validate = (payload = {}, rules = {}) => {
  const errors = {};

  for (const [field, rule] of Object.entries(rules)) {
    const value = payload[field];
    const empty = isEmpty(value);

    if (rule.required && empty) {
      errors[field] = 'ERR_REQUIRED';
      continue;
    }
    if (empty) continue; // optional + empty is OK

    if (rule.type) {
      const regex = REGEX_BY_TYPE[rule.type];
      if (regex && !regex.test(String(value))) {
        errors[field] = ERROR_BY_TYPE[rule.type] || 'ERR_INVALID_TEXT';
        continue;
      }
    }

    if (rule.enum && !rule.enum.includes(value)) {
      errors[field] = 'ERR_INVALID_VALUE';
      continue;
    }

    if (rule.minLength != null && String(value).length < rule.minLength) {
      errors[field] = 'ERR_TOO_SHORT';
      continue;
    }
    if (rule.maxLength != null && String(value).length > rule.maxLength) {
      errors[field] = 'ERR_TOO_LONG';
      continue;
    }
  }

  return {errors, isValid: Object.keys(errors).length === 0};
};

module.exports = {validate, RegexType};
