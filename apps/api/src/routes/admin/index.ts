import { Router } from "express";
import type { AuthUser } from "@miagendaapp/shared";
import { requireBusinessUser } from "../../auth/session";
import { agendaRouter } from "./agenda";
import { adminAppointmentsRouter } from "./appointments";
import { businessRouter } from "./business";
import { businessHoursRouter } from "./business-hours";
import { categoriesRouter } from "./categories";
import { adminPhotosRouter } from "./photos";
import { adminRemindersRouter } from "./reminders";
import { adminReviewsRouter } from "./reviews";
import { servicesRouter } from "./services";
import { staffRouter } from "./staff";

export const adminRouter = Router();

adminRouter.use(requireBusinessUser);
// Los profesionales tienen su propio panel en /api/staff con permisos acotados.
adminRouter.use((_req, res, next) => {
  const user = res.locals.user as AuthUser;
  if (user.role === "STAFF") {
    res.status(403).json({ error: "Tu cuenta de profesional usa el panel de equipo." });
    return;
  }
  next();
});

adminRouter.use("/business", businessRouter);
adminRouter.use("/agenda", agendaRouter);
adminRouter.use("/appointments", adminAppointmentsRouter);
adminRouter.use("/business-hours", businessHoursRouter);
adminRouter.use("/categories", categoriesRouter);
adminRouter.use("/services", servicesRouter);
adminRouter.use("/reviews", adminReviewsRouter);
adminRouter.use("/photos", adminPhotosRouter);
adminRouter.use("/reminders", adminRemindersRouter);
adminRouter.use("/staff", staffRouter);
