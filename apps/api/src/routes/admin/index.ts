import { Router } from "express";
import { requireBusinessUser } from "../../auth/session";
import { agendaRouter } from "./agenda";
import { adminAppointmentsRouter } from "./appointments";
import { businessRouter } from "./business";
import { businessHoursRouter } from "./business-hours";
import { categoriesRouter } from "./categories";
import { adminPhotosRouter } from "./photos";
import { adminReviewsRouter } from "./reviews";
import { servicesRouter } from "./services";
import { staffRouter } from "./staff";

export const adminRouter = Router();

adminRouter.use(requireBusinessUser);
adminRouter.use("/business", businessRouter);
adminRouter.use("/agenda", agendaRouter);
adminRouter.use("/appointments", adminAppointmentsRouter);
adminRouter.use("/business-hours", businessHoursRouter);
adminRouter.use("/categories", categoriesRouter);
adminRouter.use("/services", servicesRouter);
adminRouter.use("/reviews", adminReviewsRouter);
adminRouter.use("/photos", adminPhotosRouter);
adminRouter.use("/staff", staffRouter);
