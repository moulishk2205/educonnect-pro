import { FastifyPluginAsync } from 'fastify';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { authenticate, authorize } from '../../middleware/authenticate';
import { CreateFeeStructureSchema, AssignFeesSchema, InitiatePaymentSchema } from '@educonnect/types';
import { STRINGS, env } from '@educonnect/config';
import { sendMulticastPush } from '../../services/fcm.service';
import { uploadToS3 } from '../../services/s3.service';

const razorpay = new Razorpay({ key_id: env.RAZORPAY_KEY_ID, key_secret: env.RAZORPAY_KEY_SECRET });

/**
 * Finance routes — /api/v1/finance
 */
const financeRoutes: FastifyPluginAsync = async (fastify) => {
  // ── Fee Structure ─────────────────────────────────────────────────

  fastify.get('/fee-structure', { preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')] }, async (request, reply) => {
    const structures = await fastify.prisma.feeStructure.findMany({ where: { schoolId: request.jwtUser.schoolId, deletedAt: null } });
    return reply.send({ success: true, data: structures });
  });

  fastify.post('/fee-structure', { preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')] }, async (request, reply) => {
    const body = CreateFeeStructureSchema.parse(request.body);
    const structure = await fastify.prisma.feeStructure.create({ data: { schoolId: request.jwtUser.schoolId, ...body } });
    return reply.status(201).send({ success: true, data: structure });
  });

  fastify.put('/fee-structure/:id', { preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')] }, async (request, reply) => {
    const structure = await fastify.prisma.feeStructure.update({ where: { id: (request.params as { id: string }).id }, data: CreateFeeStructureSchema.partial().parse(request.body) });
    return reply.send({ success: true, data: structure });
  });

  // ── Student Fee Ledger ────────────────────────────────────────────

  fastify.get('/fees/student/:studentId', { preHandler: [authenticate] }, async (request, reply) => {
    const { studentId } = request.params as { studentId: string };
    const { schoolId } = request.jwtUser;
    const fees = await fastify.prisma.fee.findMany({
      where: { studentId, schoolId, deletedAt: null },
      include: { payments: true },
      orderBy: { dueDate: 'desc' },
    });
    const totalDue = fees.reduce((sum, f) => sum + f.amount - f.paidAmount - f.waivedAmount, 0);
    return reply.send({ success: true, data: { fees, totalDue } });
  });

  fastify.post('/fees/assign', { preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')] }, async (request, reply) => {
    const body = AssignFeesSchema.parse(request.body);
    const { schoolId } = request.jwtUser;

    // Get all students in the class/section
    const where: any = { schoolId, deletedAt: null };
    if (body.sectionId) where.sectionId = body.sectionId;
    else if (body.classId) where.section = { classId: body.classId };

    const students = await fastify.prisma.student.findMany({ where });
    if (!students.length) return reply.status(400).send({ success: false, error: { code: 'NO_STUDENTS', message: 'No students found' } });

    const structure = await fastify.prisma.feeStructure.findFirst({ where: { id: body.feeStructureId, schoolId } });
    if (!structure) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Fee structure not found' } });

    await fastify.prisma.fee.createMany({
      data: students.map((s) => ({
        schoolId,
        studentId: s.id,
        sectionId: s.sectionId ?? undefined,
        feeStructureId: body.feeStructureId,
        title: structure.name,
        amount: structure.amount,
        dueDate: new Date(body.dueDate),
        month: body.month,
        year: body.year,
        academicYear: `${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
      })),
      skipDuplicates: true,
    });

    return reply.status(201).send({ success: true, data: { message: STRINGS.finance.feesAssigned, count: students.length } });
  });

  // ── Razorpay Payment ─────────────────────────────────────────────

  /** POST /payments/initiate — Create Razorpay order */
  fastify.post('/payments/initiate', { preHandler: [authenticate] }, async (request, reply) => {
    const body = InitiatePaymentSchema.parse(request.body);
    const { schoolId } = request.jwtUser;

    const fee = await fastify.prisma.fee.findFirst({ where: { id: body.feeId, schoolId } });
    if (!fee) return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: STRINGS.finance.feeNotFound } });

    const outstanding = fee.amount - fee.paidAmount - fee.waivedAmount;
    if (outstanding <= 0) return reply.status(400).send({ success: false, error: { code: 'ALREADY_PAID', message: 'This fee has already been paid in full' } });

    const order = await razorpay.orders.create({
      amount: Math.round(outstanding * 100), // paise
      currency: 'INR',
      receipt: fee.id,
      notes: { feeId: fee.id, schoolId, studentId: fee.studentId },
    });

    await fastify.prisma.feePayment.create({ data: { schoolId, feeId: fee.id, razorpayOrderId: order.id, amount: outstanding } });
    return reply.status(201).send({ success: true, data: { message: STRINGS.finance.orderCreated, orderId: order.id, amount: outstanding, currency: 'INR', keyId: env.RAZORPAY_KEY_ID } });
  });

  /** POST /payments/verify — Razorpay webhook handler */
  fastify.post('/payments/verify', async (request, reply) => {
    // Verify HMAC signature from Razorpay
    const signature = (request.headers['x-razorpay-signature'] as string) ?? '';
    const body = JSON.stringify(request.body);
    const expectedSig = crypto.createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');
    if (signature !== expectedSig) {
      return reply.status(400).send({ success: false, error: { code: 'INVALID_SIGNATURE', message: STRINGS.finance.webhookSignatureInvalid } });
    }

    const event = request.body as { event: string; payload: { payment: { entity: { id: string; order_id: string; status: string; amount: number } } } };
    if (event.event !== 'payment.captured') return reply.send({ success: true, data: {} });

    const { id: paymentId, order_id: orderId, amount } = event.payload.payment.entity;

    const payment = await fastify.prisma.feePayment.findFirst({ where: { razorpayOrderId: orderId } });
    if (!payment || payment.isVerified) return reply.send({ success: true, data: {} });

    // Mark payment verified and update fee
    await fastify.prisma.$transaction([
      fastify.prisma.feePayment.update({ where: { id: payment.id }, data: { razorpayPaymentId: paymentId, isVerified: true, paidAt: new Date() } }),
      fastify.prisma.fee.update({ where: { id: payment.feeId }, data: { paidAmount: { increment: amount / 100 }, status: 'PAID' } }),
    ]);

    // Generate and store receipt (placeholder — full PDF via BullMQ worker)
    const receiptKey = `receipts/${payment.feeId}/${paymentId}.pdf`;
    const receiptContent = `EduConnect Pro Receipt\nPayment: ₹${amount / 100}\nTransaction: ${paymentId}\nDate: ${new Date().toLocaleDateString('en-IN')}`;
    const receiptUrl = await uploadToS3(receiptKey, receiptContent, 'application/pdf');
    await fastify.prisma.feePayment.update({ where: { id: payment.id }, data: { receiptUrl } });

    // Notify parent
    const fee = await fastify.prisma.fee.findFirst({ where: { id: payment.feeId }, include: { student: { include: { parents: { include: { parent: { include: { user: true } } } } } } } });
    if (fee) {
      const tokens = fee.student.parents.flatMap((pl) => pl.parent.user.fcmToken ? [pl.parent.user.fcmToken] : []);
      if (tokens.length) await sendMulticastPush(tokens, 'Payment Successful', STRINGS.notifications.feePaymentSuccess(String(amount / 100)), { type: 'FEE_PAID', receiptUrl });
    }

    return reply.send({ success: true, data: { message: STRINGS.finance.paymentVerified } });
  });

  // ── Fee Report ────────────────────────────────────────────────────

  fastify.get('/fees/report', { preHandler: [authenticate, authorize('ADMIN', 'FINANCE_OFFICER')] }, async (request, reply) => {
    const { schoolId } = request.jwtUser;
    const { month, classId, status } = request.query as { month?: string; classId?: string; status?: string };

    const where: any = { schoolId, deletedAt: null };
    if (month) where.month = parseInt(month);
    if (status) where.status = status;
    if (classId) where.section = { classId };

    const fees = await fastify.prisma.fee.findMany({ where, include: { student: { select: { firstName: true, lastName: true, admissionNo: true } }, payments: true } });
    const collected = fees.filter((f) => f.status === 'PAID').reduce((sum, f) => sum + f.paidAmount, 0);
    const pending = fees.filter((f) => f.status === 'PENDING').reduce((sum, f) => sum + (f.amount - f.paidAmount), 0);
    const overdue = fees.filter((f) => f.status === 'OVERDUE').reduce((sum, f) => sum + (f.amount - f.paidAmount), 0);

    return reply.send({ success: true, data: { fees, summary: { collected, pending, overdue, total: fees.length } } });
  });
};

export default financeRoutes;
