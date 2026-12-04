import express from 'express';
import authRoutes from '../modules/auth/auth.route';
import studentRoutes from '../modules/student/students.route';
import subjectRoutes from '../modules/subject/subject.router';
import classRoutes from '../modules/class/class.route';
import examRoutes from '../modules/exam/exam.route';
import attendanceRoutes from '../modules/attendance/attendacne.router';
import teacherRoutes from '../modules/teachers/teacher.routes';
import resultRoutes from '../modules/result/result.router';
import admissionRoutes from '../modules/admission/admission.routes';
import feeRoutes from '../modules/fee/router';
import teachingApplicationRoutes from '../modules/teachingApplication/teachingApplication.routes';
import noticeRoutes from '../modules/notice/notice.route';
import timetableRoutes from '../modules/timetable/timetable.routes';
import parentRoutes from '../modules/parents/parents.routes';

import notificationRoutes from '../modules/notifiction/notifictaion.routes';
import homeworkRoutes from '../modules/homework/howework.routes';
import superAdminRoutes from '../modules/superAdmin/superAdmin.route';
import hrRoutes from '../modules/hr/hr.routes';
import dashboardRoutes from '../modules/dashboard/dashboard.route';
import { dashboardSchoolRoutes } from '../modules/dashboard/dashboard-school.route';
import recruitmentRoutes from '../modules/recruitment/recruitment.routes';
import { gradingRoutes } from '../modules/grading/grading.route';
import tcRoutes from '../modules/student/tc.route';
import roleRoutes from '../modules/role/role.route';
import reportRoutes from '../modules/report/reports.route';
import publicRoutes from '../modules/public/public.route';
import ragRoutes from '../modules/rag/rag.routes';
import { schoolScope } from '../middleware/school.middleware';

const router = express.Router();

// Simple health check so the server has a default route
router.get('/health', (req, res) => {
	res.status(200).json({ success: true, message: 'API is healthy' });
});

router.use('/public', publicRoutes);

// School scoping for all authenticated routes
router.use(schoolScope);

router.use('/auth', authRoutes);
router.use('/students', studentRoutes);
router.use('/subjects', subjectRoutes);
router.use('/classes', classRoutes);
router.use('/exams', examRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/teachers', teacherRoutes);
router.use('/results', resultRoutes);
router.use('/admission', admissionRoutes);
router.use('/fees', feeRoutes);
router.use('/teaching', teachingApplicationRoutes);
router.use('/notices', noticeRoutes);
router.use('/timetable', timetableRoutes);
router.use('/homework', homeworkRoutes);
router.use('/parents', parentRoutes);
router.use('/notifications', notificationRoutes);
router.use('/hr', hrRoutes);
router.use('/recruitment', recruitmentRoutes);
router.use('/super-admin', superAdminRoutes);
router.use('/grading-rules', gradingRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/dashboard', dashboardSchoolRoutes);
router.use('/tc', tcRoutes);
router.use('/roles', roleRoutes);
router.use('/reports', reportRoutes);
router.use('/rag', ragRoutes);

export default router;
