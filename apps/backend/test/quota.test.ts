import { expect, it } from 'vitest';
import { quotaDay } from '../src/jobs/jobs.service';

it('resets quota at midnight in Shanghai regardless of server timezone', () => {
  expect(quotaDay(new Date('2026-12-31T15:59:59.999Z'))).toBe('2026-12-31');
  expect(quotaDay(new Date('2026-12-31T16:00:00.000Z'))).toBe('2027-01-01');
});
