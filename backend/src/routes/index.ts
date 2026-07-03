import { Router } from 'express';
import { anonymousRouter } from './anonymous.js';
import { questionRouter } from './questions.js';
import { practiceRouter } from './practice.js';
import { wrongRouter } from './wrongQuestions.js';
import { statisticsRouter } from './statistics.js';
import { adminRouter } from './admin.js';
import { testRouter } from './test.js';
import { adminAuthRouter } from './adminAuth.js';

export const apiRouter = Router();
apiRouter.use('/anonymous', anonymousRouter);
apiRouter.use('/questions', questionRouter);
apiRouter.use('/practice', practiceRouter);
apiRouter.use('/wrong-questions', wrongRouter);
apiRouter.use('/statistics', statisticsRouter);
apiRouter.use('/admin-auth', adminAuthRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/test', testRouter);
