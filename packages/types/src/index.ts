import { z } from 'zod';
import type {
  School,
  User,
  Student,
  Parent,
  Teacher,
  Class,
  Section,
  Subject,
  Attendance,
  Homework,
  HomeworkSubmission,
  Mark,
  Exam,
  ExamResult,
  Announcement,
  Fee,
  FeePayment,
  BusRoute,
  BusStop,
  Bus,
  Driver,
  Trip,
  GpsLog,
  LeaveRequest,
  AcademicCalendarEvent,
  ReportJob,
  Role,
  AttendanceStatus,
  HomeworkStatus,
  AnnouncementCategory,
  FeeStatus,
  LeaveStatus,
  TripStatus,
  ReportType,
  ReportStatus,
} from '@prisma/client';

// ─── Re-export Prisma types ────────────────────────────────────────────────
export type {
  School, User, Student, Parent, Teacher, Class, Section, Subject,
  Attendance, Homework, HomeworkSubmission, Mark, Exam, ExamResult,
  Announcement, Fee, FeePayment, BusRoute, BusStop, Bus, Driver, Trip,
  GpsLog, LeaveRequest, AcademicCalendarEvent, ReportJob,
  Role, AttendanceStatus, HomeworkStatus, AnnouncementCategory,
  FeeStatus, LeaveStatus, TripStatus, ReportType, ReportStatus,
};

// ─── API Standard Response Shapes ─────────────────────────────────────────

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ─── JWT Payload ───────────────────────────────────────────────────────────

export interface JwtPayload {
  userId: string;
  schoolId: string;
  role: Role;
  iat?: number;
  exp?: number;
}

// ─── Pagination ────────────────────────────────────────────────────────────

export const PaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type Pagination = z.infer<typeof PaginationSchema>;

// ─── Auth Schemas ──────────────────────────────────────────────────────────

export const RegisterSchoolSchema = z.object({
  schoolName: z.string().min(2).max(200),
  schoolCode: z.string().min(2).max(20).regex(/^[A-Z0-9_]+$/, 'Only uppercase letters, numbers, underscores'),
  address: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  pincode: z.string().regex(/^\d{6}$/, 'Must be 6-digit pincode'),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number'),
  email: z.string().email(),
  adminFirstName: z.string().min(1).max(50),
  adminLastName: z.string().min(1).max(50),
  adminPassword: z.string().min(8).max(100),
  boardAffiliation: z.string().optional(),
});
export type RegisterSchoolInput = z.infer<typeof RegisterSchoolSchema>;

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  schoolCode: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const OtpLoginSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/),
  schoolCode: z.string().min(1),
});
export type OtpLoginInput = z.infer<typeof OtpLoginSchema>;

export const OtpVerifySchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/),
  otp: z.string().length(6),
  schoolCode: z.string().min(1),
});
export type OtpVerifyInput = z.infer<typeof OtpVerifySchema>;

export const LoginResponseSchema = z.object({
  accessToken: z.string(),
  user: z.object({
    id: z.string(),
    email: z.string().email().nullable(),
    phone: z.string().nullable(),
    role: z.string(),
    schoolId: z.string(),
  }),
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

// ─── Student Schemas ───────────────────────────────────────────────────────

export const CreateStudentSchema = z.object({
  admissionNo: z.string().min(1).max(50),
  rollNo: z.string().optional(),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  dateOfBirth: z.string().datetime().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
  bloodGroup: z.string().optional(),
  address: z.string().optional(),
  sectionId: z.string().cuid().optional(),
  parentPhone: z.string().regex(/^[6-9]\d{9}$/).optional(),
  parentEmail: z.string().email().optional(),
  parentFirstName: z.string().optional(),
  parentLastName: z.string().optional(),
  parentRelation: z.string().optional(),
});
export type CreateStudentInput = z.infer<typeof CreateStudentSchema>;

export const UpdateStudentSchema = CreateStudentSchema.partial();
export type UpdateStudentInput = z.infer<typeof UpdateStudentSchema>;

// ─── Teacher Schemas ───────────────────────────────────────────────────────

export const CreateTeacherSchema = z.object({
  employeeId: z.string().min(1).max(50),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email(),
  phone: z.string().regex(/^[6-9]\d{9}$/).optional(),
  password: z.string().min(8),
  qualification: z.string().optional(),
  specialization: z.string().optional(),
  dateOfJoining: z.string().datetime().optional(),
  role: z.enum(['CLASS_TEACHER', 'SUBJECT_TEACHER']).default('SUBJECT_TEACHER'),
});
export type CreateTeacherInput = z.infer<typeof CreateTeacherSchema>;

export const UpdateTeacherSchema = CreateTeacherSchema.partial().omit({ password: true });
export type UpdateTeacherInput = z.infer<typeof UpdateTeacherSchema>;

// ─── Attendance Schemas ────────────────────────────────────────────────────

export const AttendanceStatusEnum = z.enum(['PRESENT', 'ABSENT', 'LATE', 'HOLIDAY', 'HALF_DAY']);

export const BulkMarkAttendanceSchema = z.object({
  sectionId: z.string().cuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  records: z.array(z.object({
    studentId: z.string().cuid(),
    status: AttendanceStatusEnum,
    note: z.string().max(500).optional(),
  })).min(1),
});
export type BulkMarkAttendanceInput = z.infer<typeof BulkMarkAttendanceSchema>;

export const CorrectAttendanceSchema = z.object({
  status: AttendanceStatusEnum,
  note: z.string().max(500).optional(),
});
export type CorrectAttendanceInput = z.infer<typeof CorrectAttendanceSchema>;

export const AttendanceQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

// ─── Homework Schemas ──────────────────────────────────────────────────────

export const CreateHomeworkSchema = z.object({
  sectionId: z.string().cuid(),
  subjectId: z.string().cuid(),
  title: z.string().min(3).max(200),
  description: z.string().max(5000).optional(),
  dueDate: z.string().datetime(),
  isMandatory: z.boolean().default(true),
  isScheduled: z.boolean().default(false),
  scheduledFor: z.string().datetime().optional(),
});
export type CreateHomeworkInput = z.infer<typeof CreateHomeworkSchema>;

export const SubmitHomeworkSchema = z.object({
  note: z.string().max(1000).optional(),
});
export type SubmitHomeworkInput = z.infer<typeof SubmitHomeworkSchema>;

// ─── Marks Schemas ─────────────────────────────────────────────────────────

export const BulkCreateMarksSchema = z.object({
  examId: z.string().cuid(),
  subjectId: z.string().cuid(),
  records: z.array(z.object({
    studentId: z.string().cuid(),
    marksObtained: z.number().min(0),
    maxMarks: z.number().positive(),
    remarks: z.string().optional(),
  })).min(1),
});
export type BulkCreateMarksInput = z.infer<typeof BulkCreateMarksSchema>;

// ─── Announcement Schemas ──────────────────────────────────────────────────

export const CreateAnnouncementSchema = z.object({
  title: z.string().min(3).max(200),
  body: z.string().min(10).max(10000),
  category: z.enum(['CIRCULAR', 'NOTICE', 'EVENT', 'EMERGENCY', 'GENERAL']).default('GENERAL'),
  targetAll: z.boolean().default(true),
  targetClassIds: z.array(z.string().cuid()).optional(),
  targetSectionIds: z.array(z.string().cuid()).optional(),
  isScheduled: z.boolean().default(false),
  scheduledFor: z.string().datetime().optional(),
  isEmergency: z.boolean().default(false),
});
export type CreateAnnouncementInput = z.infer<typeof CreateAnnouncementSchema>;

// ─── Message Schemas ───────────────────────────────────────────────────────

export const SendMessageSchema = z.object({
  receiverId: z.string().cuid(),
  body: z.string().min(1).max(5000),
});
export type SendMessageInput = z.infer<typeof SendMessageSchema>;

// ─── Leave Schemas ─────────────────────────────────────────────────────────

export const CreateLeaveSchema = z.object({
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(10).max(1000),
  studentId: z.string().cuid(),
});
export type CreateLeaveInput = z.infer<typeof CreateLeaveSchema>;

export const ReviewLeaveSchema = z.object({
  reviewNote: z.string().max(500).optional(),
});

// ─── Transport Schemas ─────────────────────────────────────────────────────

export const CreateRouteSchema = z.object({
  name: z.string().min(2).max(200),
  description: z.string().optional(),
});
export type CreateRouteInput = z.infer<typeof CreateRouteSchema>;

export const CreateStopSchema = z.object({
  name: z.string().min(2).max(200),
  address: z.string().optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  order: z.number().int().positive(),
  pickupTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  dropTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});
export type CreateStopInput = z.infer<typeof CreateStopSchema>;

export const CreateBusSchema = z.object({
  registrationNo: z.string().min(5).max(20),
  model: z.string().optional(),
  capacity: z.number().int().positive(),
  routeId: z.string().cuid().optional(),
});
export type CreateBusInput = z.infer<typeof CreateBusSchema>;

export const GpsPacketSchema = z.object({
  busId: z.string().cuid(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  speed: z.number().min(0).max(200),
  timestamp: z.string().datetime(),
  tripId: z.string().cuid(),
});
export type GpsPacket = z.infer<typeof GpsPacketSchema>;

export const StudentBusAssignmentSchema = z.object({
  studentId: z.string().cuid(),
  busId: z.string().cuid(),
  stopId: z.string().cuid(),
});
export type StudentBusAssignmentInput = z.infer<typeof StudentBusAssignmentSchema>;

export const StartTripSchema = z.object({
  busId: z.string().cuid(),
  routeId: z.string().cuid(),
  tripType: z.enum(['MORNING', 'AFTERNOON']),
});

// ─── Finance Schemas ───────────────────────────────────────────────────────

export const CreateFeeStructureSchema = z.object({
  name: z.string().min(2).max(100),
  classId: z.string().cuid().optional(),
  amount: z.number().positive(),
  dueDay: z.number().int().min(1).max(28),
  frequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL']),
  isOptional: z.boolean().default(false),
  academicYear: z.string().regex(/^\d{4}-\d{4}$/),
});
export type CreateFeeStructureInput = z.infer<typeof CreateFeeStructureSchema>;

export const AssignFeesSchema = z.object({
  feeStructureId: z.string().cuid(),
  sectionId: z.string().cuid().optional(),
  classId: z.string().cuid().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  month: z.number().int().min(1).max(12).optional(),
  year: z.number().int().min(2020).max(2100).optional(),
});
export type AssignFeesInput = z.infer<typeof AssignFeesSchema>;

export const InitiatePaymentSchema = z.object({
  feeId: z.string().cuid(),
});
export type InitiatePaymentInput = z.infer<typeof InitiatePaymentSchema>;

export const RazorpayWebhookSchema = z.object({
  entity: z.string(),
  account_id: z.string(),
  event: z.string(),
  contains: z.array(z.string()),
  payload: z.object({
    payment: z.object({
      entity: z.object({
        id: z.string(),
        order_id: z.string(),
        status: z.string(),
        amount: z.number(),
      }),
    }).optional(),
  }),
});

// ─── Report Schemas ────────────────────────────────────────────────────────

export const ReportTypeEnum = z.enum([
  'DAILY_ATTENDANCE', 'MONTHLY_ATTENDANCE_SUMMARY', 'ACADEMIC_PERFORMANCE',
  'FEE_COLLECTION', 'TEACHER_COMPLIANCE', 'STUDENT_PROGRESS',
]);

export const CreateReportJobSchema = z.object({
  type: ReportTypeEnum,
  params: z.object({
    date: z.string().optional(),
    classId: z.string().optional(),
    sectionId: z.string().optional(),
    examId: z.string().optional(),
    month: z.number().optional(),
    year: z.number().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
    studentId: z.string().optional(),
  }),
});
export type CreateReportJobInput = z.infer<typeof CreateReportJobSchema>;

// ─── Calendar/Timetable Schemas ────────────────────────────────────────────

export const CreateCalendarEventSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  isHoliday: z.boolean().default(false),
  color: z.string().optional(),
});
export type CreateCalendarEventInput = z.infer<typeof CreateCalendarEventSchema>;

export const CreateTimetableSlotSchema = z.object({
  classId: z.string().cuid(),
  subjectId: z.string().cuid(),
  dayOfWeek: z.number().int().min(0).max(6),
  periodNo: z.number().int().positive(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
});
export type CreateTimetableSlotInput = z.infer<typeof CreateTimetableSlotSchema>;

// ─── FCM ───────────────────────────────────────────────────────────────────

export const RegisterFcmTokenSchema = z.object({
  token: z.string().min(1),
  platform: z.enum(['ANDROID', 'IOS', 'WEB']),
});
export type RegisterFcmTokenInput = z.infer<typeof RegisterFcmTokenSchema>;

// ─── Exam Schemas ──────────────────────────────────────────────────────────

export const CreateExamSchema = z.object({
  classId: z.string().cuid(),
  name: z.string().min(2).max(100),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  academicYear: z.string().regex(/^\d{4}-\d{4}$/),
});
export type CreateExamInput = z.infer<typeof CreateExamSchema>;

// ─── School Schema ─────────────────────────────────────────────────────────

export const UpdateSchoolSchema = z.object({
  name: z.string().min(2).max(200).optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  boardAffiliation: z.string().optional(),
  academicYearStart: z.string().datetime().optional(),
  academicYearEnd: z.string().datetime().optional(),
  gpsLat: z.number().optional(),
  gpsLng: z.number().optional(),
});
export type UpdateSchoolInput = z.infer<typeof UpdateSchoolSchema>;

// ─── Subject/Class Schemas ─────────────────────────────────────────────────

export const CreateClassSchema = z.object({
  name: z.string().min(1).max(100),
  numericLevel: z.number().int().min(1).max(12),
});
export type CreateClassInput = z.infer<typeof CreateClassSchema>;

export const CreateSectionSchema = z.object({
  name: z.string().min(1).max(10),
  capacity: z.number().int().positive().default(40),
});
export type CreateSectionInput = z.infer<typeof CreateSectionSchema>;

export const CreateSubjectSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().optional(),
  classId: z.string().cuid(),
  maxMarks: z.number().positive().optional(),
  passingMarks: z.number().positive().optional(),
  isElective: z.boolean().default(false),
});
export type CreateSubjectInput = z.infer<typeof CreateSubjectSchema>;

export const AssignTeacherSchema = z.object({
  teacherId: z.string().cuid(),
  subjectId: z.string().cuid().optional(),
  sectionId: z.string().cuid(),
  academicYear: z.string().regex(/^\d{4}-\d{4}$/),
});
export type AssignTeacherInput = z.infer<typeof AssignTeacherSchema>;
