import { attendanceEnabled } from './attendanceFeature';

test('availability is deployment-wide and independent of a partner ID', () => {
  const original = process.env.REACT_APP_ATTENDANCE_ENABLED;
  try {
    process.env.REACT_APP_ATTENDANCE_ENABLED = 'true';
    expect(attendanceEnabled(1)).toBe(true);
    expect(attendanceEnabled(9876)).toBe(true);
    process.env.REACT_APP_ATTENDANCE_ENABLED = 'false';
    expect(attendanceEnabled(1)).toBe(false);
    expect(attendanceEnabled(9876)).toBe(false);
  } finally {
    if (original === undefined) delete process.env.REACT_APP_ATTENDANCE_ENABLED;
    else process.env.REACT_APP_ATTENDANCE_ENABLED = original;
  }
});
