// birthDate is a calendar date. Dates of birth are stored as "YYYY-MM-DD", which `new Date()` parses
// as UTC midnight, so read its UTC fields; reading local fields would shift it a day west of UTC.
export const calculateAge = (birthDate: Date): number => {
    const currentDate = new Date();
    let age = currentDate.getFullYear() - birthDate.getUTCFullYear();
    const monthDiff = currentDate.getMonth() - birthDate.getUTCMonth();
    if (monthDiff < 0 || (monthDiff === 0 && currentDate.getDate() < birthDate.getUTCDate())) {
        age--;
    }
    return age;
};
