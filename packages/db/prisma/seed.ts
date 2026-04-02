import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding EduConnect Pro demo data...');

  // ── School ─────────────────────────────────────────────────────────────
  const school = await prisma.school.upsert({
    where: { code: 'DEMO_SCH_001' },
    update: {},
    create: {
      name: 'Delhi Public School — Demo Branch',
      code: 'DEMO_SCH_001',
      address: '15, Sector 12, Dwarka',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110075',
      phone: '9811234567',
      email: 'admin@dpsdemo.edu.in',
      boardAffiliation: 'CBSE',
      academicYearStart: new Date('2025-04-01'),
      academicYearEnd: new Date('2026-03-31'),
      gpsLat: 28.5914,
      gpsLng: 77.0430,
    },
  });
  console.log(`✔  School: ${school.name} (${school.id})`);

  // ── Admin User ─────────────────────────────────────────────────────────
  const adminHash = await bcrypt.hash('Admin@12345', 12);
  const adminUser = await prisma.user.upsert({
    where: { email_schoolId: { email: 'admin@dpsdemo.edu.in', schoolId: school.id } },
    update: {},
    create: {
      schoolId: school.id,
      email: 'admin@dpsdemo.edu.in',
      phone: '9811234567',
      passwordHash: adminHash,
      role: 'ADMIN',
    },
  });
  console.log('✔  Admin user created');

  // ── System Config ──────────────────────────────────────────────────────
  await prisma.systemConfig.upsert({
    where: { schoolId: school.id },
    update: {},
    create: {
      schoolId: school.id,
      passingPercentage: 35,
      attendanceAlertThreshold: 75,
      feeOverdueDays: 10,
    },
  });

  // ── Classes ────────────────────────────────────────────────────────────
  const classData = [
    { name: 'Class VI', numericLevel: 6 },
    { name: 'Class VII', numericLevel: 7 },
    { name: 'Class VIII', numericLevel: 8 },
  ];
  const classes: Record<string, string> = {};
  for (const c of classData) {
    const cls = await prisma.class.upsert({
      where: { name_schoolId: { name: c.name, schoolId: school.id } },
      update: {},
      create: { schoolId: school.id, ...c },
    });
    classes[c.name] = cls.id;
  }
  console.log('✔  3 classes created');

  // ── Sections ────────────────────────────────────────────────────────────
  const sectionMap: Record<string, string> = {};
  const sectionDefs = [
    { className: 'Class VI', sectionName: 'A' },
    { className: 'Class VI', sectionName: 'B' },
    { className: 'Class VII', sectionName: 'A' },
  ];
  for (const s of sectionDefs) {
    const sec = await prisma.section.upsert({
      where: { classId_name: { classId: classes[s.className], name: s.sectionName } },
      update: {},
      create: { schoolId: school.id, classId: classes[s.className], name: s.sectionName },
    });
    sectionMap[`${s.className}-${s.sectionName}`] = sec.id;
  }
  console.log('✔  3 sections created');

  // ── Subjects ────────────────────────────────────────────────────────────
  const subjectDefs = [
    { name: 'Mathematics', code: 'MATH', classKey: 'Class VI', maxMarks: 100, passingMarks: 35 },
    { name: 'Science', code: 'SCI', classKey: 'Class VI', maxMarks: 100, passingMarks: 35 },
    { name: 'English', code: 'ENG', classKey: 'Class VI', maxMarks: 100, passingMarks: 35 },
    { name: 'Social Science', code: 'SST', classKey: 'Class VI', maxMarks: 100, passingMarks: 35 },
    { name: 'Hindi', code: 'HIN', classKey: 'Class VI', maxMarks: 100, passingMarks: 35 },
    { name: 'Mathematics', code: 'MATH', classKey: 'Class VII', maxMarks: 100, passingMarks: 35 },
    { name: 'Science', code: 'SCI', classKey: 'Class VII', maxMarks: 100, passingMarks: 35 },
    { name: 'English', code: 'ENG', classKey: 'Class VII', maxMarks: 100, passingMarks: 35 },
  ];
  const subjectIds: string[] = [];
  for (const sub of subjectDefs) {
    const subject = await prisma.subject.create({
      data: {
        schoolId: school.id,
        classId: classes[sub.classKey],
        name: sub.name,
        code: sub.code,
        maxMarks: sub.maxMarks,
        passingMarks: sub.passingMarks,
      },
    });
    subjectIds.push(subject.id);
  }
  console.log(`✔  ${subjectDefs.length} subjects created`);

  // ── Teachers ────────────────────────────────────────────────────────────
  const teacherDefs = [
    { emp: 'TCH001', first: 'Priya', last: 'Sharma', email: 'priya.sharma@dpsdemo.edu.in', role: 'CLASS_TEACHER' as const },
    { emp: 'TCH002', first: 'Rahul', last: 'Verma', email: 'rahul.verma@dpsdemo.edu.in', role: 'SUBJECT_TEACHER' as const },
    { emp: 'TCH003', first: 'Sunita', last: 'Gupta', email: 'sunita.gupta@dpsdemo.edu.in', role: 'CLASS_TEACHER' as const },
  ];
  const teacherHash = await bcrypt.hash('Teacher@12345', 12);
  const teacherIds: string[] = [];
  for (const t of teacherDefs) {
    const user = await prisma.user.create({
      data: { schoolId: school.id, email: t.email, passwordHash: teacherHash, role: t.role },
    });
    const teacher = await prisma.teacher.create({
      data: {
        schoolId: school.id,
        userId: user.id,
        employeeId: t.emp,
        firstName: t.first,
        lastName: t.last,
      },
    });
    teacherIds.push(teacher.id);
  }
  console.log('✔  3 teachers created');

  // Assign class teachers to sections
  await prisma.classTeacherAssignment.create({
    data: { schoolId: school.id, teacherId: teacherIds[0], sectionId: sectionMap['Class VI-A'], academicYear: '2025-2026' },
  });
  await prisma.classTeacherAssignment.create({
    data: { schoolId: school.id, teacherId: teacherIds[2], sectionId: sectionMap['Class VII-A'], academicYear: '2025-2026' },
  });

  // ── Students & Parents ──────────────────────────────────────────────────
  const parentHash = await bcrypt.hash('Parent@12345', 12);
  const studentHash = await bcrypt.hash('Student@12345', 12);

  const studentDefs = Array.from({ length: 20 }, (_, i) => ({
    admissionNo: `ADM${String(i + 1).padStart(4, '0')}`,
    rollNo: String(i + 1),
    firstName: ['Aarav', 'Diya', 'Arjun', 'Priya', 'Rohan', 'Ananya', 'Kiran', 'Meera', 'Vivek', 'Shruti',
                 'Aditya', 'Pooja', 'Siddharth', 'Nisha', 'Rishi', 'Kavya', 'Nikhil', 'Sneha', 'Harsh', 'Divya'][i],
    lastName: ['Kumar', 'Singh', 'Sharma', 'Patel', 'Gupta', 'Verma', 'Mishra', 'Rao', 'Joshi', 'Nair',
               'Reddy', 'Iyer', 'Chauhan', 'Bose', 'Das', 'Mehta', 'Sinha', 'Pillai', 'Banerjee', 'Khanna'][i],
    sectionId: sectionMap[i < 10 ? 'Class VI-A' : i < 15 ? 'Class VI-B' : 'Class VII-A'],
  }));

  let parentCount = 0;
  for (const s of studentDefs) {
    const stuUser = await prisma.user.create({
      data: { schoolId: school.id, email: `${s.admissionNo.toLowerCase()}@student.dpsdemo.edu.in`, passwordHash: studentHash, role: 'STUDENT' },
    });
    const student = await prisma.student.create({
      data: { schoolId: school.id, userId: stuUser.id, admissionNo: s.admissionNo, rollNo: s.rollNo, firstName: s.firstName, lastName: s.lastName, sectionId: s.sectionId, gender: 'MALE', dateOfBirth: new Date(`${2010 + (parseInt(s.rollNo) % 5)}-06-15`) },
    });
    // Create parent every 2 students (shared parents for siblings simulation)
    if (parseInt(s.rollNo) % 2 === 1) {
      const parentUser = await prisma.user.create({
        data: { schoolId: school.id, email: `parent${s.admissionNo.toLowerCase()}@gmail.com`, phone: `98${String(1000000000 + parentCount).slice(1)}`, passwordHash: parentHash, role: 'PARENT' },
      });
      const parent = await prisma.parent.create({
        data: { schoolId: school.id, userId: parentUser.id, firstName: `Parent of ${s.firstName}`, lastName: s.lastName, relation: 'Father', phone: `98${String(1000000000 + parentCount).slice(1)}` },
      });
      await prisma.parentStudentLink.create({
        data: { parentId: parent.id, studentId: student.id, isPrimary: true },
      });
      parentCount++;
    }
  }
  console.log(`✔  20 students and ${parentCount} parents created`);

  // ── Fee Structure ───────────────────────────────────────────────────────
  await prisma.feeStructure.create({
    data: { schoolId: school.id, name: 'Tuition Fee — Class VI', classId: classes['Class VI'], amount: 2500, dueDay: 10, frequency: 'MONTHLY', academicYear: '2025-2026' },
  });
  await prisma.feeStructure.create({
    data: { schoolId: school.id, name: 'Tuition Fee — Class VII', classId: classes['Class VII'], amount: 3000, dueDay: 10, frequency: 'MONTHLY', academicYear: '2025-2026' },
  });
  await prisma.feeStructure.create({
    data: { schoolId: school.id, name: 'Transport Fee', amount: 1200, dueDay: 5, frequency: 'MONTHLY', isOptional: true, academicYear: '2025-2026' },
  });
  console.log('✔  3 fee structures created');

  // ── Bus Route & Buses ───────────────────────────────────────────────────
  const route = await prisma.busRoute.create({
    data: { schoolId: school.id, name: 'Route A — Dwarka Sector 10→School', description: 'Morning and afternoon route covering Dwarka sectors' },
  });
  await prisma.busStop.createMany({
    data: [
      { routeId: route.id, name: 'Sector 10 Market', address: 'Sector 10, Dwarka', lat: 28.5850, lng: 77.0380, order: 1, pickupTime: '07:00', dropTime: '14:30' },
      { routeId: route.id, name: 'Sector 11 Park', address: 'Sector 11, Dwarka', lat: 28.5870, lng: 77.0400, order: 2, pickupTime: '07:10', dropTime: '14:20' },
      { routeId: route.id, name: 'Sector 12 Metro', address: 'Sector 12, Dwarka', lat: 28.5895, lng: 77.0415, order: 3, pickupTime: '07:20', dropTime: '14:10' },
    ],
  });

  const bus1 = await prisma.bus.create({
    data: { schoolId: school.id, routeId: route.id, registrationNo: 'DL1PC5678', model: 'Tata Starbus', capacity: 45 },
  });
  const bus2 = await prisma.bus.create({
    data: { schoolId: school.id, registrationNo: 'DL1PC9012', model: 'Ashok Leyland Lynx', capacity: 40 },
  });
  console.log('✔  2 buses and 3 stops created');

  // ── Driver ──────────────────────────────────────────────────────────────
  const driverHash = await bcrypt.hash('Driver@12345', 12);
  await prisma.driver.create({
    data: {
      schoolId: school.id,
      busId: bus1.id,
      firstName: 'Ramesh',
      lastName: 'Singh',
      phone: '9876543210',
      licenseNo: 'DL0420200123456',
      passwordHash: driverHash,
    },
  });
  console.log('✔  1 driver created');

  // ── Timetable for Class VI-A ────────────────────────────────────────────
  // Simplified: Monday & Tuesday for Class VI (subjects 0=Math, 1=Science, 2=English)
  const classVI_SubjectIds = subjectIds.slice(0, 3);
  const timetableData = [
    { dayOfWeek: 0, periodNo: 1, subjectId: classVI_SubjectIds[0], startTime: '08:00', endTime: '08:45' },
    { dayOfWeek: 0, periodNo: 2, subjectId: classVI_SubjectIds[1], startTime: '08:55', endTime: '09:40' },
    { dayOfWeek: 0, periodNo: 3, subjectId: classVI_SubjectIds[2], startTime: '09:50', endTime: '10:35' },
    { dayOfWeek: 1, periodNo: 1, subjectId: classVI_SubjectIds[2], startTime: '08:00', endTime: '08:45' },
    { dayOfWeek: 1, periodNo: 2, subjectId: classVI_SubjectIds[0], startTime: '08:55', endTime: '09:40' },
    { dayOfWeek: 1, periodNo: 3, subjectId: classVI_SubjectIds[1], startTime: '09:50', endTime: '10:35' },
  ];
  for (const slot of timetableData) {
    await prisma.timetableSlot.create({
      data: { schoolId: school.id, classId: classes['Class VI'], ...slot },
    });
  }
  console.log('✔  Timetable slots created');

  // ── Academic Calendar Events ────────────────────────────────────────────
  await prisma.academicCalendarEvent.createMany({
    data: [
      { schoolId: school.id, title: 'Republic Day', date: new Date('2026-01-26'), isHoliday: true, color: '#FF8C00' },
      { schoolId: school.id, title: 'Holi', date: new Date('2026-03-25'), isHoliday: true, color: '#FF1493' },
      { schoolId: school.id, title: 'Annual Sports Day', date: new Date('2026-02-15'), endDate: new Date('2026-02-16'), color: '#1E6B3C' },
      { schoolId: school.id, title: 'Mid-term Examination', date: new Date('2026-04-10'), endDate: new Date('2026-04-18'), color: '#E67E22' },
    ],
  });
  console.log('✔  Calendar events created');

  // ── Demo Announcement ───────────────────────────────────────────────────
  const firstTeacher = await prisma.teacher.findFirst({ where: { schoolId: school.id } });
  if (firstTeacher) {
    await prisma.announcement.create({
      data: {
        schoolId: school.id,
        authorId: firstTeacher.id,
        title: 'Welcome to EduConnect Pro!',
        body: 'We are excited to roll out our new school management platform. All students and parents can now track attendance, homework, fees, and bus tracking from their mobile apps. Please download the app and log in with your credentials.',
        category: 'GENERAL',
        targetAll: true,
        publishedAt: new Date(),
      },
    });
  }
  console.log('✔  Demo announcement created');

  // ── Finance Officer User ────────────────────────────────────────────────
  await prisma.user.create({
    data: {
      schoolId: school.id,
      email: 'finance@dpsdemo.edu.in',
      phone: '9899887766',
      passwordHash: await bcrypt.hash('Finance@12345', 12),
      role: 'FINANCE_OFFICER',
    },
  });

  // ── Transport Manager User ──────────────────────────────────────────────
  await prisma.user.create({
    data: {
      schoolId: school.id,
      email: 'transport@dpsdemo.edu.in',
      phone: '9888776655',
      passwordHash: await bcrypt.hash('Transport@12345', 12),
      role: 'TRANSPORT_MANAGER',
    },
  });
  console.log('✔  Finance officer and Transport manager created');

  console.log('\n🎉 Seed complete! Demo credentials:');
  console.log('   Admin:             admin@dpsdemo.edu.in       / Admin@12345');
  console.log('   Teacher(s):        priya.sharma@dpsdemo...    / Teacher@12345');
  console.log('   Finance Officer:   finance@dpsdemo.edu.in     / Finance@12345');
  console.log('   Transport Manager: transport@dpsdemo.edu.in   / Transport@12345');
  console.log('   School Code:       DEMO_SCH_001');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
