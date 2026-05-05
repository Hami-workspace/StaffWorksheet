import { format, differenceInMinutes, parseISO, isAfter, setHours, setMinutes, setSeconds } from 'date-fns';
import { settingsManager } from './storage';

/**
 * Returns today's date as a string (YYYY-MM-DD)
 */
export const getTodayStr = () => {
  return format(new Date(), 'yyyy-MM-dd');
};

/**
 * Checks if the current time is past the dynamic lock time today.
 * Now async because settings are fetched from Firebase.
 * Returns true if locked, false otherwise.
 */
export const isPastLockTime = async () => {
  const settings = await settingsManager.getSettings();
  const [hours, minutes] = settings.lockTime.split(':').map(Number);
  
  const now = new Date();
  const lockTime = setSeconds(setMinutes(setHours(new Date(), hours), minutes), 0);
  return isAfter(now, lockTime);
};

export const isHoliday = async (dateStr) => {
  const settings = await settingsManager.getSettings();
  return settings.holidays.includes(dateStr);
};

/**
 * Calculates work hours given checkIn and checkOut ISO strings.
 * Returns hours as a float with 2 decimal places.
 */
export const calculateWorkHours = (checkInStr, checkOutStr) => {
  if (!checkInStr || !checkOutStr) return 0;
  
  const checkIn = parseISO(checkInStr);
  const checkOut = parseISO(checkOutStr);
  
  const diffMinutes = differenceInMinutes(checkOut, checkIn);
  if (diffMinutes < 0) return 0;
  
  return (diffMinutes / 60).toFixed(2);
};

/**
 * Gets an array of the last N days as YYYY-MM-DD strings.
 */
export const getLastNDays = (n) => {
  const dates = [];
  const today = new Date();
  for (let i = 0; i < n; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dates.push(format(d, 'yyyy-MM-dd'));
  }
  return dates;
};
