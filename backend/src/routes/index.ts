import { Router } from "express";
import { authRouter } from "@/routes/auth.routes";
import { folderRouter } from "@/routes/folder.routes";
import { fileRouter } from "@/routes/file.routes";
import { trashRouter } from "@/routes/trash.routes";
import { libraryRouter } from "@/routes/library.routes";
import { shareRouter } from "@/routes/share.routes";
import { publicShareRouter } from "@/routes/publicShare.routes";
import { adminRouter } from "@/routes/admin.routes";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
apiRouter.use("/folders", folderRouter);
apiRouter.use("/files", fileRouter);
apiRouter.use("/trash", trashRouter);
apiRouter.use("/library", libraryRouter);
apiRouter.use("/shares", shareRouter);
apiRouter.use("/s", publicShareRouter);
apiRouter.use("/admin", adminRouter);
