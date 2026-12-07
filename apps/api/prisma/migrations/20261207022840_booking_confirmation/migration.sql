-- AlterTable
ALTER TABLE "Business" ADD COLUMN     "autoConfirmAppointments" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "requiresApproval" BOOLEAN NOT NULL DEFAULT false;
