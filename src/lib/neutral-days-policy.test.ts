import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addRegistroDays, calculateStreak } from './registro-rules';

const sql = readFileSync('drizzle/migrations/0010_split_neutral_days_student_policies.sql', 'utf8');
const policy = (name: string) => sql.slice(sql.indexOf(name), sql.indexOf(';', sql.indexOf(name)));

describe('student neutral-day access', () => {
  it('lets the student READ every own neutral day, including trainer-marked ones from 30 days ago', () => {
    const select = policy('neutral_days_student_select');
    expect(select).toMatch(/FOR SELECT/);
    expect(select).toMatch(/USING \(student_id = auth\.uid\(\)\)/);
    expect(select).not.toMatch(/created_by|log_date/);
  });
  it('keeps writes limited to own rows from the last 7 days and gives no delete', () => {
    for (const name of ['neutral_days_student_insert', 'neutral_days_student_update']) {
      expect(policy(name)).toMatch(/created_by = auth\.uid\(\) AND log_date >= .*- 7\)/);
    }
    expect(sql).not.toMatch(/FOR DELETE/);
  });
  it('a trainer-marked neutral day from 30 days ago does not break the streak', () => {
    const today = '2026-11-27';
    const travel = addRegistroDays(today, -30);
    const logs = [];
    for (let i = 31; i >= 1; i--) {
      const d = addRegistroDays(today, -i);
      if (d !== travel) logs.push({ log_date: d, daily_score: 90 });
    }
    expect(calculateStreak(logs, [travel], today).current_streak).toBe(30);
    expect(calculateStreak(logs, [], today).current_streak).toBeLessThan(30);
  });
});
