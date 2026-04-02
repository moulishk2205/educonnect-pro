/**
 * All user-facing strings for the EduConnect Pro platform.
 * Foundation for multilingual / i18n support.
 * Never hardcode user-facing text in application code — always import from here.
 */

export const STRINGS = {
  // ── Auth ──────────────────────────────────────────────────────────────────
  auth: {
    loginSuccess: 'Login successful',
    logoutSuccess: 'Logged out successfully',
    registrationSuccess: 'School registered successfully',
    invalidCredentials: 'Invalid email or password',
    tokenExpired: 'Your session has expired. Please log in again.',
    tokenInvalid: 'Authentication token is invalid.',
    otpSent: 'OTP sent to your registered mobile number',
    otpInvalid: 'Invalid or expired OTP',
    unauthorized: 'You are not authorized to access this resource',
    forbidden: 'Access denied for your role',
    accountInactive: 'Your account has been deactivated. Please contact the school admin.',
    passwordResetSuccess: 'Password updated successfully',
    schoolNotFound: 'School not found',
  },

  // ── Academic ──────────────────────────────────────────────────────────────
  attendance: {
    markedSuccess: 'Attendance marked successfully',
    alreadyMarked: 'Attendance has already been marked for this class today',
    notFound: 'Attendance record not found',
    correctionSuccess: 'Attendance corrected successfully',
    correctionWindowClosed: 'Attendance correction window is closed after 8 PM',
    disputeSubmitted: 'Attendance dispute submitted for review',
  },
  homework: {
    createdSuccess: 'Homework uploaded successfully',
    updatedSuccess: 'Homework updated successfully',
    deletedSuccess: 'Homework deleted successfully',
    submittedSuccess: 'Homework submitted successfully',
    notFound: 'Homework not found',
    alreadySubmitted: 'You have already submitted this homework',
    dueDatePast: 'The due date for this homework has passed',
  },
  marks: {
    savedSuccess: 'Marks saved successfully',
    importSuccess: 'Marks imported successfully from Excel',
    importFailed: 'Failed to parse Excel file. Check the format and try again.',
    notFound: 'Marks record not found',
  },
  leave: {
    requestedSuccess: 'Leave request submitted successfully',
    approvedSuccess: 'Leave request approved',
    rejectedSuccess: 'Leave request rejected',
    notFound: 'Leave request not found',
    alreadyProcessed: 'This leave request has already been processed',
  },
  timetable: {
    createdSuccess: 'Timetable slot created',
    updatedSuccess: 'Timetable slot updated',
    conflictError: 'A timetable conflict exists for this class/period',
  },
  calendar: {
    eventCreated: 'Calendar event created',
    eventDeleted: 'Calendar event deleted',
  },

  // ── Communication ─────────────────────────────────────────────────────────
  announcements: {
    created: 'Announcement published successfully',
    updated: 'Announcement updated',
    deleted: 'Announcement deleted',
    notFound: 'Announcement not found',
    readMarked: 'Marked as read',
  },
  messages: {
    sent: 'Message sent',
    notFound: 'Message not found',
  },
  notifications: {
    tokenRegistered: 'Device registered for push notifications',
    // FCM notification bodies
    attendanceAbsent: (name: string) => `${name} was marked absent today.`,
    attendanceLate: (name: string) => `${name} was marked late today.`,
    homeworkNew: (subject: string, due: string) => `New homework in ${subject}. Due: ${due}`,
    busApproaching: (stop: string, eta: string) => `Bus approaching ${stop} — ETA ${eta}`,
    busAtStop: (stop: string) => `Bus has arrived at ${stop}. Please board now.`,
    busDelay: 'Bus is delayed. Updated ETA will be shared shortly.',
    feeDue: (amount: string, date: string) => `Fee of ₹${amount} is due on ${date}.`,
    feeOverdue: (amount: string) => `Fee of ₹${amount} is overdue. Please pay immediately.`,
    feePaymentSuccess: (amount: string) => `Fee payment of ₹${amount} received. Receipt generated.`,
    announcementNew: (title: string) => `New announcement: ${title}`,
    sosAlert: (busNo: string, location: string) => `SOS from Bus ${busNo} at ${location}. Dispatch immediately.`,
  },

  // ── Transport ─────────────────────────────────────────────────────────────
  transport: {
    routeCreated: 'Bus route created',
    routeUpdated: 'Bus route updated',
    routeDeleted: 'Bus route deleted',
    stopCreated: 'Bus stop added',
    stopUpdated: 'Bus stop updated',
    stopDeleted: 'Bus stop removed',
    busCreated: 'Bus added to fleet',
    busUpdated: 'Bus details updated',
    tripStarted: 'Trip started successfully',
    tripEnded: 'Trip ended successfully',
    sosTriggered: 'SOS alert sent to admin and transport manager',
    studentBoarded: 'Student marked as boarded',
    assignmentCreated: 'Student assigned to bus route',
    assignmentDeleted: 'Bus assignment removed',
    notFound: 'Bus / route not found',
    noActiveTrip: 'No active trip found for this bus',
  },

  // ── Finance ───────────────────────────────────────────────────────────────
  finance: {
    feeStructureCreated: 'Fee structure created',
    feeStructureUpdated: 'Fee structure updated',
    feesAssigned: 'Fees assigned to students',
    orderCreated: 'Payment order created',
    paymentVerified: 'Payment verified and receipt generated',
    paymentFailed: 'Payment verification failed. Please contact the school office.',
    webhookSignatureInvalid: 'Razorpay webhook signature verification failed',
    feeNotFound: 'Fee record not found',
    receiptGenerated: 'Receipt generated and saved',
  },

  // ── Admin ─────────────────────────────────────────────────────────────────
  admin: {
    studentCreated: 'Student profile created',
    studentUpdated: 'Student profile updated',
    studentDeleted: 'Student profile deactivated',
    studentsImported: (count: number) => `${count} students imported successfully`,
    studentsPromoted: (count: number) => `${count} students promoted to next class`,
    teacherCreated: 'Teacher profile created',
    teacherUpdated: 'Teacher profile updated',
    teacherDeleted: 'Teacher profile deactivated',
    classCreated: 'Class created',
    sectionCreated: 'Section created',
    subjectCreated: 'Subject created',
    assignmentSaved: 'Assignment saved',
    schoolProfileUpdated: 'School profile updated',
    configSaved: 'Configuration saved',
  },

  // ── Reporting ─────────────────────────────────────────────────────────────
  reporting: {
    jobQueued: 'Report generation queued',
    jobNotFound: 'Report job not found',
    reportReady: 'Your report is ready for download',
    reportFailed: 'Report generation failed. Please try again.',
  },

  // ── Generic ───────────────────────────────────────────────────────────────
  generic: {
    notFound: 'Resource not found',
    internalError: 'An internal error occurred. Please try again.',
    validationError: 'Validation failed. Check the request data.',
    success: 'Operation completed successfully',
    pageLimitExceeded: 'Page limit cannot exceed 100 items',
    fileTooLarge: 'File size exceeds maximum allowed limit',
    invalidFileType: 'Invalid file type. Allowed: PDF, images, Excel.',
  },
} as const;

export type Strings = typeof STRINGS;
