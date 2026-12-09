import { describe, it, expect, vi, afterEach } from 'vitest';
import { calculateAge } from '../utils/age';

// Deleting process.env.TZ does not reset Node's time zone, so restore the resolved zone explicitly.
const originalTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

// "Now" is local noon on the given day. Birth dates use the stored "YYYY-MM-DD" format.
const at = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12, 0, 0);
const dob = (isoDate: string) => new Date(isoDate);

const ageOn = (now: Date, birthDate: string) => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    return calculateAge(dob(birthDate));
};

afterEach(() => {
    vi.useRealTimers();
    process.env.TZ = originalTimeZone;
});

describe('calculateAge', () => {
    it.each([
        ['birthday today', at(2026, 6, 15), '2013-06-15', 13],
        ['birthday tomorrow', at(2026, 6, 15), '2013-06-16', 12],
        ['birthday yesterday', at(2026, 6, 15), '2013-06-14', 13],
        ['birthday next month', at(2026, 6, 15), '2013-07-01', 12],
        ['birthday last month', at(2026, 6, 15), '2013-05-31', 13],
        ['18th birthday today', at(2026, 6, 15), '2008-06-15', 18],
        ['18th birthday tomorrow', at(2026, 6, 15), '2008-06-16', 17],
        ['born today', at(2026, 6, 15), '2026-06-15', 0],
        ['New Year boundary, day before', at(2026, 12, 31), '2008-01-01', 18],
        ['New Year boundary, birthday Dec 31', at(2026, 1, 1), '2008-12-31', 17],
    ])('%s', (_label, now, birthDate, expected) => {
        expect(ageOn(now, birthDate)).toBe(expected);
    });

    describe('leap-day birthdays', () => {
        it.each([
            ['Feb 28 of a non-leap year (birthday not reached yet)', at(2026, 2, 28), 17],
            ['Mar 1 of a non-leap year', at(2026, 3, 1), 18],
            ['Feb 28 of a leap year', at(2028, 2, 28), 19],
            ['Feb 29 of a leap year', at(2028, 2, 29), 20],
        ])('on %s', (_label, now, expected) => {
            expect(ageOn(now, '2008-02-29')).toBe(expected);
        });
    });

    // "YYYY-MM-DD" parses as UTC midnight. Reading its local fields would move the birthday a day early
    // west of UTC, so check the boundary in zones on both sides of UTC.
    describe.each(['America/Los_Angeles', 'UTC', 'Pacific/Auckland'])('in %s', timeZone => {
        it('turns 13 on the birthday, not the day before', () => {
            process.env.TZ = timeZone;

            expect(ageOn(at(2026, 6, 14), '2013-06-15')).toBe(12);
            expect(ageOn(at(2026, 6, 15), '2013-06-15')).toBe(13);
        });
    });
});
