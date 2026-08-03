import { Router, type IRouter } from "express";
import healthRouter from "./health";
import propertiesRouter from "./properties";
import reviewsRouter from "./reviews";
import analyticsRouter from "./analytics";
import insightsRouter from "./insights";
import scraperRouter from "./scraper";

const router: IRouter = Router();

router.use(healthRouter);
router.use(propertiesRouter);
router.use(reviewsRouter);
router.use(analyticsRouter);
router.use(insightsRouter);
router.use(scraperRouter);

export default router;
