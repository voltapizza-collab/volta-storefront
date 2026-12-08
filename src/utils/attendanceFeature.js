// One deployment flag for the SaaS. Tenant permissions are enforced by the API.
export const attendanceEnabled = () => process.env.REACT_APP_ATTENDANCE_ENABLED === 'true';
