import { Router } from "express";
import { requireBusinessUser } from "../../auth/session";
import { businessRouter } from "./business";
import { categoriesRouter } from "./categories";
import { servicesRouter } from "./services";
import { staffRouter } from "./staff";

export const adminRouter = Router();

adminRouter.use(requireBusinessUser);
adminRouter.use("/business", businessRouter);
adminRouter.use("/categories", categoriesRouter);
adminRouter.use("/services", servicesRouter);
adminRouter.use("/staff", staffRouter);
